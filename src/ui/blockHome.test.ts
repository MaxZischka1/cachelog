import { blockHomeAction, canPlanTomorrow } from './blockHome';

const base = { publishedDay: '2026-12-05', dirty: false, today: '2026-12-05' };

describe('blockHomeAction', () => {
  it('starts with a first plan', () => {
    expect(blockHomeAction({ ...base, publishedDay: undefined })).toBe('plan-first');
  });
  it('offers publishing while there are unpublished changes', () => {
    expect(blockHomeAction({ ...base, dirty: true, publishedDay: '2026-12-01' })).toBe('publish');
    expect(blockHomeAction({ ...base, dirty: true, publishedDay: undefined })).toBe('publish');
  });
  it('shows no main button once a plan is out and nothing is being edited', () => {
    expect(blockHomeAction(base)).toBeUndefined();
    expect(blockHomeAction({ ...base, publishedDay: '2026-12-04' })).toBeUndefined();
    expect(blockHomeAction({ ...base, publishedDay: '2026-12-06' })).toBeUndefined();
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
