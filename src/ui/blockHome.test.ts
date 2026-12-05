import { blockHomeAction, canPlanTomorrow } from './blockHome';

const base = { publishedDay: '2026-12-05', dirty: false, today: '2026-12-05', awaiting: 0 };

describe('blockHomeAction', () => {
  it('starts with a first plan', () => {
    expect(blockHomeAction({ ...base, publishedDay: undefined })).toBe('plan-first');
  });
  it('puts unpublished changes ahead of everything else', () => {
    expect(blockHomeAction({ ...base, dirty: true, awaiting: 3, publishedDay: '2026-12-01' })).toBe('publish');
    expect(blockHomeAction({ ...base, dirty: true, publishedDay: undefined })).toBe('publish');
  });
  it('asks for today’s plan when the published one is old', () => {
    expect(blockHomeAction({ ...base, publishedDay: '2026-12-04', awaiting: 3 })).toBe('plan-today');
  });
  it('asks to send while someone has not confirmed, including tomorrow’s plan', () => {
    expect(blockHomeAction({ ...base, awaiting: 1 })).toBe('send');
    expect(blockHomeAction({ ...base, publishedDay: '2026-12-06', awaiting: 1 })).toBe('send');
  });
  it('otherwise offers editing', () => {
    expect(blockHomeAction(base)).toBe('edit');
  });
});

describe('canPlanTomorrow', () => {
  it('is offered once today’s or an older plan is out and nothing is drafted', () => {
    expect(canPlanTomorrow(base)).toBe(true);
    expect(canPlanTomorrow({ ...base, publishedDay: '2026-12-04' })).toBe(true);
  });
  it('is not offered over unpublished changes, before a first plan, or once tomorrow is out', () => {
    expect(canPlanTomorrow({ ...base, dirty: true })).toBe(false);
    expect(canPlanTomorrow({ ...base, publishedDay: undefined })).toBe(false);
    expect(canPlanTomorrow({ ...base, publishedDay: '2026-12-06' })).toBe(false);
  });
});
