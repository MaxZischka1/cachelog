import { createTaskProgress, stepStatus } from './taskProgress';

describe('task progress', () => {
  it('shows the label at once, follows reports, and is gone when the job ends', async () => {
    const t = createTaskProgress();
    const seen: unknown[] = [];
    t.subscribe(() => seen.push(t.getSnapshot()));
    let finish!: () => void;
    const job = t.run('Opening the map…', async (report) => {
      expect(t.getSnapshot()).toEqual({ label: 'Opening the map…' });
      report(stepStatus('Drawing the map…', 2, 4));
      await new Promise<void>((r) => (finish = r));
      report(null);
    });
    expect(t.getSnapshot()).toEqual({ label: 'Drawing the map…', fraction: 0.25 });
    finish();
    await job;
    expect(t.getSnapshot()).toBeNull();
    expect(seen[0]).toEqual({ label: 'Opening the map…' });
  });

  it('clears the bar when the job throws and passes the error on', async () => {
    const t = createTaskProgress();
    await expect(t.run('Restoring…', async () => { throw new Error('This file is damaged.'); })).rejects.toThrow('This file is damaged.');
    expect(t.getSnapshot()).toBeNull();
  });

  it('hides while the person decides and shows again at the next stage', async () => {
    const t = createTaskProgress();
    await t.run('Opening the map…', async (report) => {
      report(null);
      expect(t.getSnapshot()).toBeNull();
      report({ label: 'Saving…', fraction: 0.75 });
      expect(t.getSnapshot()).toEqual({ label: 'Saving…', fraction: 0.75 });
    });
  });

  it('lets only the newest job own the bar', async () => {
    const t = createTaskProgress();
    let first!: () => void;
    const a = t.run('First', (report) => new Promise<void>((r) => { first = () => { report({ label: 'stale' }); r(); }; }));
    let second!: () => void;
    const b = t.run('Second', () => new Promise<void>((r) => (second = r)));
    first();
    await a;
    expect(t.getSnapshot()).toEqual({ label: 'Second' });
    second();
    await b;
    expect(t.getSnapshot()).toBeNull();
  });

  it('keeps the bar short of full until the job is done', () => {
    expect(stepStatus('x', 1, 4).fraction).toBe(0);
    expect(stepStatus('x', 4, 4).fraction).toBe(0.75);
  });
});
