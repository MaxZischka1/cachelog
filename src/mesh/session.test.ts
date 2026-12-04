import { encodeFrame, type Frame } from './codec';
import { encodeBagFrame, type BagAck } from './bagSync';
import { FROM_NUM, FROM_RADIO, MeshSession, TO_RADIO, type MeshFrame, type MeshGatt } from './session';

jest.mock('./protobuf', () => ({
  configRequest: (id: number) => new Uint8Array([0xaa, id]),
  directPacket: (to: number, key: Uint8Array, id: number) => new Uint8Array([0xbb, id & 0xff, to, key[0]]),
  readRadioBattery: (port: number, payload: Uint8Array) => port === 67 ? payload[0] : undefined,
  readRadio: (bytes: Uint8Array) => {
    if (bytes[0] === 1) return { case: 'myInfo', value: { myNodeNum: bytes[1] } };
    if (bytes[0] === 2) return { case: 'configCompleteId', value: bytes[1] };
    if (bytes[0] === 4) return { case: 'packet', value: {
      from: bytes[1], payloadVariant: { case: 'decoded', value: { portnum: 67, payload: bytes.slice(2) } },
    } };
    return { case: 'packet', value: {
      from: bytes[1], to: bytes[2], pkiEncrypted: bytes[3] === 1, publicKey: new Uint8Array(32).fill(bytes[4]),
      payloadVariant: { case: 'decoded', value: { portnum: bytes[5] === 1 ? 256 : 1, payload: bytes.slice(6) } },
    } };
  },
}));

const myInfo = (node: number) => new Uint8Array([1, node]);
const configComplete = (id: number) => new Uint8Array([2, id]);

class FakeGatt implements MeshGatt {
  readonly writes: { characteristic: string; data: Uint8Array }[] = [];
  readonly subscriptions: string[] = [];
  private queue: Uint8Array[] = [];
  private wake?: () => void;
  private inFlight = 0;
  maxInFlight = 0;

  constructor(private readonly reportedLocalId = 1) {}

  async read(characteristic: string) {
    expect(characteristic).toBe(FROM_RADIO);
    await this.track();
    return this.queue.shift() ?? new Uint8Array();
  }

  async write(characteristic: string, data: Uint8Array) {
    this.writes.push({ characteristic, data });
    await this.track();
    if (this.writes.length === 1) {
      this.queue.push(myInfo(this.reportedLocalId), configComplete(7));
      this.wake?.();
    }
  }

  async subscribe(characteristic: string, wake: () => void) {
    this.subscriptions.push(characteristic);
    this.wake = wake;
    return () => { this.wake = undefined; };
  }

  receive(...frames: Uint8Array[]) {
    this.queue.push(...frames);
    this.wake?.();
  }

  private async track() {
    this.inFlight++;
    this.maxInFlight = Math.max(this.maxInFlight, this.inFlight);
    await new Promise(resolve => setTimeout(resolve, 1));
    this.inFlight--;
  }
}

describe('MeshSession GATT handshake and serialized queue', () => {
  it('requests config, waits for local identity and completion, and serializes sends', async () => {
    const gatt = new FakeGatt();
    const errors: Error[] = [];
    const session = new MeshSession(gatt, {
      local: 1, peers: [{ node: 2, key: new Uint8Array(32).fill(9) }], configId: 7,
      onFrame: () => undefined,
      onError: error => errors.push(error),
    });

    await session.start();
    expect(gatt.subscriptions).toEqual([FROM_NUM]);
    expect(gatt.writes[0].characteristic).toBe(TO_RADIO);
    expect([...gatt.writes[0].data]).toEqual([0xaa, 7]);

    await Promise.all([
      session.send({ kind: 'received', scope: '0123456789abcdef', revision: 1, digest: 'abcdef0123456789' }, 10, 2),
      session.send({ kind: 'confirmed', scope: '0123456789abcdef', revision: 1, digest: 'abcdef0123456789' }, 11, 2),
    ]);
    expect(gatt.writes).toHaveLength(3);
    expect(gatt.writes.map(write => write.characteristic)).toEqual([TO_RADIO, TO_RADIO, TO_RADIO]);
    expect(gatt.writes.slice(1).map(({ data }) => [...data])).toEqual([[0xbb, 10, 2, 9], [0xbb, 11, 2, 9]]);
    expect(errors).toEqual([]);
    expect(gatt.maxInFlight).toBe(1);
    session.stop();
  });

  it('rejects a mismatched local identity and reports the failed handshake', async () => {
    const gatt = new FakeGatt(3);
    const errors: Error[] = [];
    const session = new MeshSession(gatt, {
      local: 1, peers: [{ node: 2, key: new Uint8Array(32) }], configId: 7,
      onFrame: () => undefined,
      onError: error => errors.push(error),
    });
    await expect(session.start()).rejects.toThrow('Unexpected local radio ID');
    expect(errors.map(error => error.message)).toContain('Unexpected local radio ID');
  });
});

it('accepts battery readings from the local radio and assignments from the pinned encrypted peer', async () => {
  const gatt = new FakeGatt();
  const received: MeshFrame[] = [];
  const batteryLevels: number[] = [];
  const errors: Error[] = [];
  let accept: ((frame: MeshFrame) => void) | undefined;
  const accepted = new Promise<MeshFrame>(resolve => { accept = resolve; });
  const session = new MeshSession(gatt, {
    local: 1, peers: [{ node: 2, key: new Uint8Array(32).fill(9) }], configId: 7,
    onBattery: level => batteryLevels.push(level),
    onFrame: frame => { received.push(frame); accept?.(frame); },
    onError: error => errors.push(error),
  });
  const assignment: Frame = {
    kind: 'plan', scope: '0123456789abcdef', revision: 2,
    publishedAt: '2026-11-26T13:00:00Z', pieceId: 'east', cacheId: 'cache-4',
  };
  const payload = encodeFrame(assignment);
  const packet = (from: number, to: number, encrypted: number, key: number, port = 1) =>
    Uint8Array.from([3, from, to, encrypted, key, port, ...payload]);
  await session.start();
  try {
    gatt.receive(
      Uint8Array.of(4, 2, 5), Uint8Array.of(4, 1, 0), Uint8Array.of(4, 1, 101),
      packet(3, 1, 1, 9), packet(2, 3, 1, 9), packet(2, 1, 0, 9),
      packet(2, 1, 1, 8), packet(2, 1, 1, 9, 0), packet(2, 1, 1, 9),
    );
    await expect(accepted).resolves.toEqual(assignment);
    expect(received).toEqual([assignment]);
    expect(batteryLevels).toEqual([0, 101]);
    expect(errors).toEqual([]);
  } finally {
    session.stop();
  }
});

it('routes both assignment and bag-up frames and rejects mismatched sender keys', async () => {
  const gatt = new FakeGatt();
  const senders: number[] = [];
  let resolveLast: (() => void) | undefined;
  const receivedLast = new Promise<void>(resolve => { resolveLast = resolve; });
  const session = new MeshSession(gatt, {
    local: 1, configId: 7,
    peers: [{ node: 2, key: new Uint8Array(32).fill(9) }, { node: 3, key: new Uint8Array(32).fill(8) }],
    onFrame: (_frame, from) => {
      senders.push(from);
      if (from === 3) resolveLast?.();
    },
    onError: error => { throw error; },
  });
  const receipt: Frame = { kind: 'received', scope: '0123456789abcdef', revision: 1, digest: 'abcdef0123456789' };
  const ack: BagAck = { kind: 'bag-ack', scope: '0123456789abcdef', entryId: 'bag-1', digest: 'abcdef0123456789' };
  const packet = (from: number, key: number, payload: Uint8Array) =>
    Uint8Array.from([3, from, 1, 1, key, 1, ...payload]);

  await session.start();
  try {
    await expect(session.send(receipt, 12, 4)).rejects.toThrow('Recipient radio is not pinned');
    await session.send(receipt, 13, 2);
    await session.send(ack, 14, 3);
    expect(gatt.writes.slice(1).map(({ data }) => [...data])).toEqual([[0xbb, 13, 2, 9], [0xbb, 14, 3, 8]]);
    gatt.receive(
      packet(2, 8, encodeBagFrame(ack)),
      packet(4, 8, encodeBagFrame(ack)),
      packet(2, 9, encodeFrame(receipt)),
      packet(3, 8, encodeBagFrame(ack)),
    );
    await receivedLast;
    expect(senders).toEqual([2, 3]);
  } finally {
    session.stop();
  }
});
