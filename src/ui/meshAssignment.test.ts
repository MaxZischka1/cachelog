import { sampleVersion } from '../core/plan/testFixtures';
import { digestFor, type Receipt } from '../mesh/codec';
import { activeRadioAssignment, applyAssignmentReceipt, assignmentFrameFor, canAcceptAssignmentFrame } from './meshAssignment';

const base = sampleVersion(1);
const next = (edit: (content: ReturnType<typeof sampleVersion>['content']) => void = () => {}) => {
  const content = {
    ...base.content,
    planters: base.content.planters.map((item) => ({ ...item })),
    pieces: base.content.pieces.map((item) => ({ ...item, polygon: item.polygon.map((p) => [...p] as [number, number]) })),
    caches: base.content.caches.map((item) => ({ ...item, position: [...item.position] as [number, number], trees: item.trees.map((t) => ({ ...t })) })),
    assignments: [{ ...base.content.assignments[0], pieceId: 'pc2', cacheId: 'c2' }],
    hazards: base.content.hazards.map((item) => ({ ...item, geometry: item.geometry.map((p) => [...p] as [number, number]) })),
  };
  edit(content);
  return { ...base, version: 2, parentVersion: 1, publishedAt: '2026-05-12T14:00:00.000Z', content };
};

test('assignment-only patch names existing plan geometry and cache IDs', () => {
  const frame = assignmentFrameFor(next(), base, 'p1');
  expect(frame).toMatchObject({ kind: 'plan', revision: 2, pieceId: 'pc2', cacheId: 'c2' });
  expect(canAcceptAssignmentFrame(frame, base, 'p1')).toBe(true);
});

test('sender refuses a redundant resend when the target assignment did not change', () => {
  const sameAssignment = next((content) => {
    content.assignments = base.content.assignments.map((item) => ({ ...item }));
  });
  expect(() => assignmentFrameFor(sameAssignment, base, 'p1')).toThrow(/did not change/);
});

test('sender refuses any change to plan data outside assignments', () => {
  const changedShape = next((content) => { content.pieces[0].polygon[0][0] += 0.0001; });
  const changedCache = next((content) => { content.caches[0].position[0] += 0.0001; });
  const changedHazard = next((content) => { content.hazards[0].note = 'moved'; });
  for (const candidate of [changedShape, changedCache, changedHazard]) {
    expect(() => assignmentFrameFor(candidate, base, 'p1')).toThrow(/Share the full plan file/);
  }
});

test('receiver rejects unknown IDs, wrong recipient scope, and skipped revisions', () => {
  const frame = assignmentFrameFor(next(), base, 'p1');
  expect(canAcceptAssignmentFrame({ ...frame, pieceId: 'unknown-piece' }, base, 'p1')).toBe(false);
  expect(canAcceptAssignmentFrame(frame, base, 'p2')).toBe(false);
  expect(canAcceptAssignmentFrame({ ...frame, revision: 3 }, base, 'p1')).toBe(false);
});

test('matching receipts advance delivery only and late receipts preserve confirmation', () => {
  const assignment = assignmentFrameFor(next(), base, 'p1');
  const receipt: Receipt = {
    kind: 'received', scope: assignment.scope, revision: assignment.revision, digest: digestFor(assignment),
  };
  const confirm = { ...receipt, kind: 'confirmed' as const };
  expect(applyAssignmentReceipt(assignment, 'pending', receipt)).toBe('delivered');
  expect(applyAssignmentReceipt(assignment, 'pending', confirm)).toBe('confirmed');
  expect(applyAssignmentReceipt(assignment, 'confirmed', receipt)).toBe('confirmed');
  expect(applyAssignmentReceipt(assignment, 'delivered', { ...confirm, revision: 1 })).toBe('delivered');
  expect(applyAssignmentReceipt(assignment, 'pending', { ...confirm, digest: '0123456789abcdef' })).toBe('pending');
});

test('a confirmed radio assignment only overlays its original planter and baseline', () => {
  const frame = assignmentFrameFor(next(), base, 'p1');
  const saved = {
    blockId: base.blockId, planterId: 'p1', baselinePublishedAt: base.publishedAt,
    version: frame.revision, pieceId: frame.pieceId, cacheId: frame.cacheId, digest: digestFor(frame),
  };
  expect(activeRadioAssignment(saved, base, 'p1')).toBe(saved);
  expect(activeRadioAssignment(saved, base, 'p2')).toBeUndefined();
  expect(activeRadioAssignment(saved, next(), 'p1')).toBeUndefined();
  expect(activeRadioAssignment(saved, { ...base, publishedAt: next().publishedAt }, 'p1')).toBeUndefined();
  expect(activeRadioAssignment({ ...saved, cacheId: 'unknown' }, base, 'p1')).toBeUndefined();
});

test('rejects a sibling publication with the same revision and map IDs', () => {
  const frame = assignmentFrameFor(next(), base, 'p1');
  const sibling = { ...base, publishedAt: '2026-05-12T13:59:59.000Z' };
  expect(canAcceptAssignmentFrame(frame, base, 'p1')).toBe(true);
  expect(canAcceptAssignmentFrame(frame, sibling, 'p1')).toBe(false);
});
