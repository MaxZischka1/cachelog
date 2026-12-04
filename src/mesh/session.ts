import { decodeFrame, encodeFrame, type Frame } from './codec';
import { decodeBagFrame, encodeBagFrame, type BagSyncFrame } from './bagSync';
import { configRequest, directPacket, readRadio, readRadioBattery } from './protobuf';

export const SERVICE_UUID = '6ba1b218-15a8-461f-9fa8-5dcae273eafd';
export const FROM_NUM = 'ed9da18c-a800-4f66-a670-aa7547e34453';
export const FROM_RADIO = '2c55e69e-4993-11ed-b878-0242ac120002';
export const TO_RADIO = 'f75c76d2-129e-4dad-a1dd-7866124401e7';

export interface MeshGatt {
  read(characteristic: string): Promise<Uint8Array>;
  write(characteristic: string, data: Uint8Array): Promise<void>;
  subscribe(characteristic: string, wake: () => void): Promise<() => void>;
}

export interface RadioPeer {
  node: number;
  key: Uint8Array;
}

export type MeshFrame = Frame | BagSyncFrame;

interface Options {
  local: number;
  peers: readonly RadioPeer[];
  configId: number;
  onBattery?(level: number): void;
  onFrame(frame: MeshFrame, from: number): Promise<void> | void;
  onError(error: Error): void;
}

function uint32(n: number) {
  return Number.isInteger(n) && n > 0 && n <= 0xffffffff;
}

function isNodeNumber(n: number) {
  return uint32(n) && n !== 0xffffffff;
}

/** One connected peripheral with an explicit list of pinned peers. */
export class MeshSession {
  private state: 'fresh' | 'starting' | 'ready' | 'stopped' = 'fresh';
  private unsubscribe?: () => void;
  private finish?: (error?: Error) => void;
  private serial: Promise<void> = Promise.resolve();
  private dirty = false;
  private draining = false;
  private localSeen = false;
  private configSeen = false;
  private readonly pinnedKeys = new Map<number, Uint8Array>();

  constructor(private readonly gatt: MeshGatt, private readonly options: Options) {
    if (!uint32(options.configId) || !isNodeNumber(options.local) || !options.peers.length) {
      throw new Error('Invalid radio pairing');
    }
    for (const { node, key } of options.peers) {
      if (!isNodeNumber(node) || node === options.local || key.length !== 32 || this.pinnedKeys.has(node)) {
        throw new Error('Invalid pinned radio pairing');
      }
      this.pinnedKeys.set(node, key.slice());
    }
  }

  private active() {
    return this.state !== 'stopped';
  }

  private io<T>(op: () => Promise<T>): Promise<T> {
    const result = this.serial.then(() => {
      if (!this.active()) throw new Error('Radio disconnected');
      return op();
    });
    this.serial = result.then(() => undefined, () => undefined);
    return result;
  }

  start(): Promise<void> {
    if (this.state !== 'fresh') return Promise.reject(new Error('Create a new session to reconnect'));
    this.state = 'starting';
    return new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => this.fail(new Error('Radio configuration timed out')), 30000);
      this.finish = error => {
        clearTimeout(timer);
        this.finish = undefined;
        if (error) reject(error);
        else resolve();
      };
      void this.connect().catch(error => this.fail(error));
    });
  }

  private async connect() {
    const unsubscribe = await this.gatt.subscribe(FROM_NUM, this.wake);
    if (!this.active()) { unsubscribe(); return; }
    this.unsubscribe = unsubscribe;
    await this.io(() => this.gatt.write(TO_RADIO, configRequest(this.options.configId)));
    this.wake();
  }

  private wake = () => {
    if (!this.active()) return;
    this.dirty = true;
    if (!this.draining) void this.drain().catch(error => this.fail(error));
  };

  private async drain() {
    this.draining = true;
    try {
      while (this.active() && this.dirty) {
        this.dirty = false;
        while (this.active()) {
          const bytes = await this.io(() => this.gatt.read(FROM_RADIO));
          if (!this.active() || bytes.length === 0) break;
          if (bytes.length > 512) throw new Error('Oversized radio envelope');
          await this.handle(bytes);
        }
      }
    } finally {
      this.draining = false;
    }
  }

  private async handle(bytes: Uint8Array) {
    const value = readRadio(bytes);
    if (value.case === 'myInfo') {
      if (value.value.myNodeNum !== this.options.local) throw new Error('Unexpected local radio ID');
      this.localSeen = true;
    } else if (value.case === 'configCompleteId' && value.value === this.options.configId) {
      this.configSeen = true;
    } else if (value.case === 'packet' && this.state === 'ready') {
      const packet = value.value;
      if (this.options.onBattery && packet.from === this.options.local && packet.payloadVariant.case === 'decoded') {
        const { portnum, payload } = packet.payloadVariant.value;
        const level = readRadioBattery(portnum, payload);
        if (level !== undefined) this.options.onBattery(level);
        return;
      }
      const peerKey = this.pinnedKeys.get(packet.from);
      if (!peerKey || packet.to !== this.options.local ||
          !packet.pkiEncrypted || packet.publicKey.length !== 32 ||
          !packet.publicKey.every((byte, i) => byte === peerKey[i]) ||
          packet.payloadVariant.case !== 'decoded' || packet.payloadVariant.value.portnum !== 256) return;
      const { payload } = packet.payloadVariant.value;
      const frame = decodeFrame(payload) ?? decodeBagFrame(payload);
      if (frame) await this.options.onFrame(frame, packet.from);
    }
    if (this.state === 'starting' && this.configSeen && this.localSeen) {
      this.state = 'ready';
      this.finish?.();
    }
  }

  async send(frame: MeshFrame, packetId: number, to: number) {
    if (this.state !== 'ready') throw new Error('Radio handshake incomplete');
    if (!uint32(packetId)) throw new Error('Invalid packet ID');
    const peerKey = this.pinnedKeys.get(to);
    if (!peerKey) throw new Error('Recipient radio is not pinned');
    const payload = frame.kind === 'bagup' || frame.kind === 'bag-void' || frame.kind === 'bag-ack'
      ? encodeBagFrame(frame)
      : encodeFrame(frame);
    const data = directPacket(to, peerKey, packetId, payload);
    try {
      await this.io(() => this.gatt.write(TO_RADIO, data));
      if (!this.active()) throw new Error('Radio disconnected during write');
    } catch (error) {
      this.fail(error);
      throw error;
    }
  }

  private fail(reason: unknown) {
    if (!this.active()) return;
    const error = reason instanceof Error ? reason : new Error(String(reason));
    this.close(error);
    this.options.onError(error);
  }

  private close(error: Error) {
    this.state = 'stopped';
    this.finish?.(error);
    this.unsubscribe?.();
    this.unsubscribe = undefined;
  }

  stop() {
    this.close(new Error('Radio session stopped'));
  }
}
