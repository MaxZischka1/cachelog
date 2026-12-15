import { encodeFrame } from './codec';
import { encodeJoinFrame, joinCommit, joinScope, type JoinFrame } from './join';
import { FROM_NUM, FROM_RADIO, MeshSession, TO_RADIO, type MeshGatt } from './session';

// Fake wire format, one tag byte then fields:
// 1 myInfo [node] · 2 configComplete [id] · 5 nodeInfo [num, keyByte|0, verified]
// 6 config.security [keyByte] · 3 packet [from, to, pki, keyByte, ...payload]
jest.mock('./protobuf', () => ({
  NODES_ONLY_NONCE: 69421,
  configRequest: (id: number) => new Uint8Array([0xaa, id === 69421 ? 0xee : id]),
  directPacket: (to: number, key: Uint8Array) => new Uint8Array([0xbb, to, key[0]]),
  broadcastPacket: (id: number, payload: Uint8Array) => new Uint8Array([0xcc, ...payload]),
  addContactPacket: (local: number, id: number, c: { node: number; key: Uint8Array }) => new Uint8Array([0xdd, local, c.node, c.key[0]]),
  readRadioBattery: () => undefined,
  readRadio: (bytes: Uint8Array) => {
    switch (bytes[0]) {
      case 1: return { case: 'myInfo', value: { myNodeNum: bytes[1] } };
      case 2: return { case: 'configCompleteId', value: bytes[1] === 0xee ? 69421 : bytes[1] };
      case 5: return { case: 'nodeInfo', value: {
        num: bytes[1], isKeyManuallyVerified: bytes[3] === 1,
        user: { publicKey: bytes[2] ? new Uint8Array(32).fill(bytes[2]) : new Uint8Array() },
      } };
      case 6: return { case: 'config', value: { payloadVariant: { case: 'security', value: { publicKey: new Uint8Array(32).fill(bytes[1]), privateKey: new Uint8Array(32).fill(1) } } } };
      default: return { case: 'packet', value: {
        from: bytes[1], to: bytes[2] === 0xff ? 0xffffffff : bytes[2], pkiEncrypted: bytes[3] === 1, publicKey: new Uint8Array(32).fill(bytes[4]),
        payloadVariant: { case: 'decoded', value: { portnum: 256, payload: bytes.slice(5) } },
      } };
    }
  },
}));

class Gatt implements MeshGatt {
  writes: Uint8Array[] = [];
  private queue: Uint8Array[] = [];
  private wake?: () => void;
  /** Called on every write so a test can play the radio. */
  onWrite?: (data: Uint8Array, gatt: Gatt) => void;
  constructor(private readonly bootstrap: Uint8Array[]) {}
  async read(c: string) { expect(c).toBe(FROM_RADIO); return this.queue.shift() ?? new Uint8Array(); }
  async write(c: string, data: Uint8Array) {
    expect(c).toBe(TO_RADIO);
    this.writes.push(data);
    if (this.writes.length === 1) this.receive(...this.bootstrap);
    else this.onWrite?.(data, this);
  }
  async subscribe(_c: string, wake: () => void) { expect(_c).toBe(FROM_NUM); this.wake = wake; return () => undefined; }
  receive(...frames: Uint8Array[]) { this.queue.push(...frames); setTimeout(() => this.wake?.(), 0); }
}

const BOSS = 0x10;
const PLANTER = 0x20;
const boot = [Uint8Array.of(1, BOSS), Uint8Array.of(5, BOSS, 7, 0), Uint8Array.of(2, 5)];
const tick = () => new Promise(resolve => setTimeout(resolve, 15));
const scope = joinScope('b', BOSS, new Uint8Array(32).fill(7));
const request: JoinFrame = {
  kind: 'join-req', boss: BOSS, scope, planterId: 'sam', key: new Uint8Array(32).fill(9),
  commit: joinCommit({ scope, planterId: 'sam', boss: { node: BOSS, key: new Uint8Array(32).fill(7) }, planter: { node: PLANTER, key: new Uint8Array(32).fill(9) } }, new Uint8Array(16)),
};
const broadcast = (from: number, payload: Uint8Array) => Uint8Array.of(3, from, 0xff, 0, 0, ...payload);

async function open(gatt: Gatt, extra: Partial<ConstructorParameters<typeof MeshSession>[1]> = {}) {
  const frames: { frame: unknown; from: number }[] = [];
  const broadcasts: { frame: JoinFrame; from: number }[] = [];
  const session = new MeshSession(gatt, {
    peers: [], configId: 5,
    onFrame: (frame, from) => { frames.push({ frame, from }); },
    onBroadcast: (frame, from) => { broadcasts.push({ frame, from }); },
    onError: e => { throw e; },
    ...extra,
  });
  await session.start();
  return { session, frames, broadcasts };
}

describe('identity from the handshake', () => {
  it('adopts the node ID and key with no typing and no peers', async () => {
    const { session } = await open(new Gatt(boot));
    expect(session.identity?.node).toBe(BOSS);
    expect([...session.identity!.key!]).toEqual(new Array(32).fill(7));
    session.stop();
  });

  it('falls back to the security config public key', async () => {
    const { session } = await open(new Gatt([Uint8Array.of(1, BOSS), Uint8Array.of(6, 8), Uint8Array.of(2, 5)]));
    expect([...session.identity!.key!]).toEqual(new Array(32).fill(8));
    session.stop();
  });

  it('reports no key when the radio has none, and still rejects a wrong expected node', async () => {
    const { session } = await open(new Gatt([Uint8Array.of(1, BOSS), Uint8Array.of(2, 5)]));
    expect(session.identity?.key).toBeUndefined();
    session.stop();
    const bad = new MeshSession(new Gatt(boot), { local: 0x99, peers: [], configId: 5, onFrame: () => undefined, onError: () => undefined });
    await expect(bad.start()).rejects.toThrow('Unexpected local radio ID');
  });
});

describe('unauthenticated pairing broadcasts', () => {
  it('delivers only the three pairing frames and never other kinds', async () => {
    const gatt = new Gatt(boot);
    const { session, broadcasts, frames } = await open(gatt);
    const allow = encodeJoinFrame({ kind: 'join-allow', session: '0123456789abcdef', planterId: 'sam' });
    const cl1 = encodeFrame({ kind: 'received', scope: '0123456789abcdef', revision: 1, digest: 'abcdef0123456789' });
    gatt.receive(
      broadcast(PLANTER, encodeJoinFrame(request)),
      broadcast(PLANTER, allow),
      broadcast(PLANTER, cl1),
      broadcast(PLANTER, new TextEncoder().encode('["CJ1","q"')),
      broadcast(BOSS, encodeJoinFrame(request)),
    );
    await tick();
    expect(broadcasts.map(b => b.frame.kind)).toEqual(['join-req']);
    expect(broadcasts[0].from).toBe(PLANTER);
    expect(frames).toEqual([]);
    session.stop();
  });

  it('does not accept a pairing request inside a direct PKI message', async () => {
    const gatt = new Gatt(boot);
    const { session, frames, broadcasts } = await open(gatt, { peers: [{ node: PLANTER, key: new Uint8Array(32).fill(9) }] });
    gatt.receive(Uint8Array.of(3, PLANTER, BOSS, 1, 9, ...encodeJoinFrame(request)));
    await tick();
    expect(frames).toEqual([]);
    expect(broadcasts).toEqual([]);
    session.stop();
  });

  it('accepts allow and plan-held only through a pinned PKI message with the right key', async () => {
    const gatt = new Gatt(boot);
    const { session, frames } = await open(gatt, { peers: [{ node: PLANTER, key: new Uint8Array(32).fill(9) }] });
    const held = encodeJoinFrame({ kind: 'plan-held', scope, planterId: 'sam', version: 2, publishedAt: '2026-12-05T13:00:00.000Z' });
    gatt.receive(Uint8Array.of(3, PLANTER, BOSS, 1, 9, ...held), Uint8Array.of(3, PLANTER, BOSS, 1, 8, ...held), Uint8Array.of(3, PLANTER, BOSS, 0, 9, ...held));
    await tick();
    expect(frames.map(f => (f.frame as JoinFrame).kind)).toEqual(['plan-held']);
    session.stop();
  });

  it('sends pairing frames only as broadcast', async () => {
    const gatt = new Gatt(boot);
    const { session } = await open(gatt, { peers: [{ node: PLANTER, key: new Uint8Array(32).fill(9) }] });
    await session.broadcast(request as never, 77);
    expect(gatt.writes.at(-1)![0]).toBe(0xcc);
    await expect(session.send(request, 78, PLANTER)).rejects.toThrow('broadcast');
    await session.send({ kind: 'join-allow', session: '0123456789abcdef', planterId: 'sam' }, 79, PLANTER);
    expect(gatt.writes.at(-1)![0]).toBe(0xbb);
    session.stop();
  });

  it('can pin a planter after a join is allowed', async () => {
    const gatt = new Gatt(boot);
    const { session } = await open(gatt);
    await expect(session.send({ kind: 'join-allow', session: '0123456789abcdef', planterId: 'sam' }, 1, PLANTER)).rejects.toThrow('not pinned');
    session.addPeer({ node: PLANTER, key: new Uint8Array(32).fill(9) });
    await session.send({ kind: 'join-allow', session: '0123456789abcdef', planterId: 'sam' }, 2, PLANTER);
    expect(() => session.addPeer({ node: BOSS, key: new Uint8Array(32).fill(1) })).toThrow();
    session.stop();
  });
});

describe('add_contact and read-back', () => {
  const contact = { node: PLANTER, key: new Uint8Array(32).fill(9), longName: 'Sam', shortName: '7F3A' };

  it('writes a local admin packet to our own radio and refuses to add ourselves', async () => {
    const gatt = new Gatt(boot);
    const { session } = await open(gatt);
    await session.pushContact(contact, 5);
    expect([...gatt.writes.at(-1)!]).toEqual([0xdd, BOSS, PLANTER, 9]);
    await expect(session.pushContact({ ...contact, node: BOSS }, 6)).rejects.toThrow('Invalid contact');
    session.stop();
  });

  it('reports verified only after the radio lists the key as verified', async () => {
    const gatt = new Gatt(boot);
    gatt.onWrite = (_d, g) => g.receive(Uint8Array.of(5, PLANTER, 9, 1), Uint8Array.of(2, 0xee));
    const { session } = await open(gatt);
    await expect(session.readBackContact(PLANTER, contact.key, 1, 200)).resolves.toBe('verified');
    session.stop();
  });

  it('says key-only when the radio holds the key without the verified mark, and missing otherwise', async () => {
    const gatt = new Gatt(boot);
    gatt.onWrite = (_d, g) => g.receive(Uint8Array.of(5, PLANTER, 9, 0), Uint8Array.of(2, 0xee));
    const { session } = await open(gatt);
    await expect(session.readBackContact(PLANTER, contact.key, 1, 200)).resolves.toBe('key-only');
    await expect(session.readBackContact(PLANTER, new Uint8Array(32).fill(4), 1, 200)).resolves.toBe('missing');
    session.stop();
    const quiet = new Gatt(boot);
    const other = await open(quiet);
    await expect(other.session.readBackContact(PLANTER, contact.key, 2, 30)).resolves.toBe('missing');
    other.session.stop();
  });

  it('a different key under the same node is not reported as saved', async () => {
    const gatt = new Gatt(boot);
    gatt.onWrite = (_d, g) => g.receive(Uint8Array.of(5, PLANTER, 3, 1), Uint8Array.of(2, 0xee));
    const { session } = await open(gatt);
    await expect(session.readBackContact(PLANTER, contact.key, 1, 200)).resolves.toBe('missing');
    session.stop();
  });
});
