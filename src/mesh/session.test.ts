import { FROM_NUM, FROM_RADIO, MeshSession, TO_RADIO, type MeshGatt } from './session';

jest.mock('./protobuf', () => ({
  configRequest: (id: number) => new Uint8Array([0xaa, id]),
  directPacket: (_to: number, _key: Uint8Array, id: number) => new Uint8Array([0xbb, id & 0xff]),
  readRadio: (bytes: Uint8Array) => bytes[0] === 1
    ? { case: 'myInfo', value: { myNodeNum: bytes[1] } }
    : { case: 'configCompleteId', value: bytes[1] },
}));

const myInfo = (node: number) => new Uint8Array([1, node]);
const configComplete = (id: number) => new Uint8Array([2, id]);

class FakeGatt implements MeshGatt {
  readonly writes: Array<{ characteristic: string; data: Uint8Array }> = [];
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
      local: 1, peer: 2, peerKey: new Uint8Array(32).fill(9), configId: 7,
      onFrame: () => undefined,
      onError: error => errors.push(error),
    });

    await session.start();
    expect(gatt.subscriptions).toEqual([FROM_NUM]);
    expect(gatt.writes[0].characteristic).toBe(TO_RADIO);
    expect([...gatt.writes[0].data]).toEqual([0xaa, 7]);

    await Promise.all([
      session.send({ kind: 'received', scope: '0123456789abcdef', revision: 1, digest: 'abcdef0123456789' }, 10),
      session.send({ kind: 'confirmed', scope: '0123456789abcdef', revision: 1, digest: 'abcdef0123456789' }, 11),
    ]);
    expect(gatt.writes).toHaveLength(3);
    expect(gatt.writes.map(write => write.characteristic)).toEqual([TO_RADIO, TO_RADIO, TO_RADIO]);
    expect(gatt.writes.slice(1).map(({ data }) => [...data])).toEqual([[0xbb, 10], [0xbb, 11]]);
    expect(errors).toEqual([]);
    expect(gatt.maxInFlight).toBe(1);
    session.stop();
  });

  it('rejects a mismatched local identity and reports the failed handshake', async () => {
    const gatt = new FakeGatt(3);
    const errors: Error[] = [];
    const session = new MeshSession(gatt, {
      local: 1, peer: 2, peerKey: new Uint8Array(32), configId: 7,
      onFrame: () => undefined,
      onError: error => errors.push(error),
    });
    await expect(session.start()).rejects.toThrow('Unexpected local radio ID');
    expect(errors.map(error => error.message)).toContain('Unexpected local radio ID');
  });
});
