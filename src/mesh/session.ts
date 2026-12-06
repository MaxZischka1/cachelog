import { decodeFrame, encodeFrame, type Frame } from './codec';
import { decodeBagFrame, encodeBagFrame, type BagSyncFrame } from './bagSync';
import { decodeJoinFrame, encodeJoinFrame, type JoinFrame } from './join';
import {
  NODES_ONLY_NONCE, addContactPacket, broadcastPacket, configRequest, directPacket, readRadio, readRadioBattery,
  type ContactInput,
} from './protobuf';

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

export type MeshFrame = Frame | BagSyncFrame | JoinFrame;
/** The only frames accepted from an unauthenticated broadcast. */
export type BroadcastJoinFrame = Extract<JoinFrame, { kind: 'join-req' | 'join-challenge' | 'join-reveal' }>;

export interface RadioIdentity {
  node: number;
  /** Absent while the radio has no identity key (for example no LoRa region set). */
  key?: Uint8Array;
}

/** What a radio's own node list says about a peer. */
export interface ContactView {
  key?: Uint8Array;
  verified: boolean;
}

interface Options {
  /** Expected local node. When omitted the session adopts whatever the radio reports. */
  local?: number;
  peers: readonly RadioPeer[];
  configId: number;
  onBattery?(level: number): void;
  onFrame(frame: MeshFrame, from: number): Promise<void> | void;
  /** Unauthenticated pairing broadcast. Treat as hostile. */
  onBroadcast?(frame: BroadcastJoinFrame, from: number): Promise<void> | void;
  onError(error: Error): void;
}

function uint32(n: number) {
  return Number.isInteger(n) && n > 0 && n <= 0xffffffff;
}

function isNodeNumber(n: number) {
  return uint32(n) && n !== 0xffffffff;
}

const MAX_TRACKED_NODES = 256;

function sameKey(a: Uint8Array | undefined, b: Uint8Array) {
  return !!a && a.length === b.length && a.every((v, i) => v === b[i]);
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
  private localNode?: number;
  private localKey?: Uint8Array;
  private securityKey?: Uint8Array;
  private readonly contacts = new Map<number, ContactView>();
  private nodeListDone: (() => void)[] = [];
  private readonly pinnedKeys = new Map<number, Uint8Array>();

  constructor(private readonly gatt: MeshGatt, private readonly options: Options) {
    if (!uint32(options.configId) || (options.local !== undefined && !isNodeNumber(options.local))) {
      throw new Error('Invalid radio pairing');
    }
    for (const { node, key } of options.peers) this.pin(node, key);
  }

  private pin(node: number, key: Uint8Array) {
    if (!isNodeNumber(node) || node === (this.localNode ?? this.options.local) || key.length !== 32 ||
        this.pinnedKeys.has(node)) {
      throw new Error('Invalid pinned radio pairing');
    }
    this.pinnedKeys.set(node, key.slice());
  }

  /** Pin another peer on a live session, for example after the boss allows a join request. */
  addPeer(peer: RadioPeer) {
    this.pin(peer.node, peer.key);
  }

  /** Stop trusting a peer on this session, for example when its planter's radio is replaced. */
  removePeer(node: number) {
    this.pinnedKeys.delete(node);
  }

  /** Who this radio says it is. Available once the handshake finished. */
  get identity(): RadioIdentity | undefined {
    if (this.localNode === undefined) return undefined;
    return { node: this.localNode, key: this.localKey ?? this.securityKey };
  }

  contact(node: number): ContactView | undefined {
    return this.contacts.get(node);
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

  private trackContact(node: number, view: ContactView) {
    if (!this.contacts.has(node) && this.contacts.size >= MAX_TRACKED_NODES) return;
    this.contacts.set(node, view);
  }

  private async handle(bytes: Uint8Array) {
    const value = readRadio(bytes);
    if (value.case === 'myInfo') {
      const reported = value.value.myNodeNum;
      if (this.options.local !== undefined && reported !== this.options.local) throw new Error('Unexpected local radio ID');
      if (!isNodeNumber(reported) || this.pinnedKeys.has(reported)) throw new Error('Unexpected local radio ID');
      this.localNode = reported;
      this.localSeen = true;
    } else if (value.case === 'nodeInfo') {
      const info = value.value;
      const key: Uint8Array | undefined = info.user?.publicKey;
      const usable = key && key.length === 32 ? key.slice() : undefined;
      if (info.num === this.localNode) {
        if (usable) this.localKey = usable;
      } else if (isNodeNumber(info.num)) {
        this.trackContact(info.num, { key: usable, verified: !!info.isKeyManuallyVerified });
      }
    } else if (value.case === 'config' && value.value.payloadVariant?.case === 'security') {
      // The security block also carries the private key. Read the public half and drop the rest.
      const key: Uint8Array | undefined = value.value.payloadVariant.value.publicKey;
      if (key && key.length === 32) this.securityKey = key.slice();
    } else if (value.case === 'configCompleteId' && value.value === this.options.configId) {
      this.configSeen = true;
    } else if (value.case === 'configCompleteId' && value.value === NODES_ONLY_NONCE) {
      const waiting = this.nodeListDone;
      this.nodeListDone = [];
      for (const done of waiting) done();
    } else if (value.case === 'packet' && this.state === 'ready') {
      const packet = value.value;
      if (this.options.onBattery && packet.from === this.localNode && packet.payloadVariant.case === 'decoded') {
        const { portnum, payload } = packet.payloadVariant.value;
        const level = readRadioBattery(portnum, payload);
        if (level !== undefined) this.options.onBattery(level);
        return;
      }
      if (packet.payloadVariant.case === 'decoded' && packet.payloadVariant.value.portnum === 256 &&
          packet.to === 0xffffffff && !packet.pkiEncrypted && this.options.onBroadcast) {
        // Unauthenticated: accept only the three pairing frames, and say nothing else about them.
        if (!isNodeNumber(packet.from) || packet.from === this.localNode) return;
        const frame = decodeJoinFrame(packet.payloadVariant.value.payload);
        if (frame && (frame.kind === 'join-req' || frame.kind === 'join-challenge' || frame.kind === 'join-reveal')) {
          await this.options.onBroadcast(frame, packet.from);
        }
        return;
      }
      const peerKey = this.pinnedKeys.get(packet.from);
      if (!peerKey || packet.to !== this.localNode ||
          !packet.pkiEncrypted || packet.publicKey.length !== 32 ||
          !packet.publicKey.every((byte, i) => byte === peerKey[i]) ||
          packet.payloadVariant.case !== 'decoded' || packet.payloadVariant.value.portnum !== 256) return;
      const { payload } = packet.payloadVariant.value;
      const frame = decodeFrame(payload) ?? decodeBagFrame(payload) ?? decodeJoinFrame(payload);
      // Broadcast-only join frames are never accepted from a direct, authenticated message.
      if (frame && !('kind' in frame && (frame.kind === 'join-req' || frame.kind === 'join-challenge' || frame.kind === 'join-reveal'))) {
        await this.options.onFrame(frame, packet.from);
      }
    }
    if (this.state === 'starting' && this.configSeen && this.localSeen) {
      this.state = 'ready';
      this.finish?.();
    }
  }

  private async write(data: Uint8Array) {
    try {
      await this.io(() => this.gatt.write(TO_RADIO, data));
      if (!this.active()) throw new Error('Radio disconnected during write');
    } catch (error) {
      this.fail(error);
      throw error;
    }
  }

  async send(frame: MeshFrame, packetId: number, to: number) {
    if (this.state !== 'ready') throw new Error('Radio handshake incomplete');
    if (!uint32(packetId)) throw new Error('Invalid packet ID');
    const peerKey = this.pinnedKeys.get(to);
    if (!peerKey) throw new Error('Recipient radio is not pinned');
    if ('kind' in frame && (frame.kind === 'join-req' || frame.kind === 'join-challenge' || frame.kind === 'join-reveal')) {
      throw new Error('Pairing frames are broadcast, not sent to a pinned radio');
    }
    const payload = 'revision' in frame
      ? encodeFrame(frame)
      : 'entry' in frame || frame.kind === 'bag-ack' ? encodeBagFrame(frame) : encodeJoinFrame(frame);
    await this.write(directPacket(to, peerKey, packetId, payload));
  }

  /** Broadcast a pairing frame to anyone in direct range. */
  async broadcast(frame: BroadcastJoinFrame, packetId: number) {
    if (this.state !== 'ready') throw new Error('Radio handshake incomplete');
    if (!uint32(packetId)) throw new Error('Invalid packet ID');
    await this.write(broadcastPacket(packetId, encodeJoinFrame(frame)));
  }

  /** Ask this phone's own radio to hold a peer's key. No reply: use readBackContact to confirm. */
  async pushContact(contact: ContactInput, packetId: number) {
    if (this.state !== 'ready' || this.localNode === undefined) throw new Error('Radio handshake incomplete');
    if (!uint32(packetId) || !isNodeNumber(contact.node) || contact.key.length !== 32 || contact.node === this.localNode) {
      throw new Error('Invalid contact');
    }
    await this.write(addContactPacket(this.localNode, packetId, contact));
  }

  /** Re-read the radio's node list and report whether it now holds exactly this key, marked verified. */
  async readBackContact(node: number, key: Uint8Array, attempts = 3, waitMs = 4000): Promise<'verified' | 'key-only' | 'missing'> {
    for (let i = 0; i < attempts; i++) {
      if (this.state !== 'ready') throw new Error('Radio handshake incomplete');
      const done = new Promise<boolean>(resolve => {
        const timer = setTimeout(() => resolve(false), waitMs);
        this.nodeListDone.push(() => { clearTimeout(timer); resolve(true); });
      });
      this.contacts.delete(node);
      await this.write(configRequest(NODES_ONLY_NONCE));
      await done;
      const view = this.contacts.get(node);
      if (view && sameKey(view.key, key)) return view.verified ? 'verified' : 'key-only';
    }
    return 'missing';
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
    const waiting = this.nodeListDone;
    this.nodeListDone = [];
    for (const done of waiting) done();
  }

  stop() {
    this.close(new Error('Radio session stopped'));
  }
}
