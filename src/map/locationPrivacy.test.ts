const mockRead = jest.fn();
const mockWrite = jest.fn();
jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: mockRead, setItemSync: mockWrite }));

function boot() {
  let privacy!: typeof import('./locationPrivacy');
  jest.isolateModules(() => { privacy = jest.requireActual('./locationPrivacy'); });
  return privacy;
}

beforeEach(() => {
  mockRead.mockReset().mockReturnValue(null);
  mockWrite.mockReset();
});

it('honors the device opt-out across launches and only resumes on explicit opt-in', () => {
  const app = boot();
  expect(app.locationAllowed()).toBe(true);
  app.setLocationAllowed(false);
  expect(app.locationAllowed()).toBe(false);
  expect(mockWrite).toHaveBeenCalledWith('cachelog.location.v1', 'off');
  mockRead.mockReturnValue('off');
  const next = boot();
  expect(next.locationAllowed()).toBe(false);
  next.setLocationAllowed(true);
  expect(next.locationAllowed()).toBe(true);
  expect(mockWrite).toHaveBeenLastCalledWith('cachelog.location.v1', 'on');
});

it('keeps watches disabled when storage is unavailable or corrupt', () => {
  mockRead.mockReturnValue('broken');
  expect(boot().locationAllowed()).toBe(false);
  const fail = () => { throw new Error('unavailable'); };
  mockRead.mockImplementation(fail);
  expect(boot().locationAllowed()).toBe(false);
  mockRead.mockReturnValue('on');
  const app = boot();
  expect(app.locationAllowed()).toBe(true);
  mockWrite.mockImplementation(fail);
  expect(() => app.setLocationAllowed(false)).toThrow('unavailable');
  expect(app.locationAllowed()).toBe(false);
  expect(() => app.setLocationAllowed(true)).toThrow('unavailable');
  expect(app.locationAllowed()).toBe(false);
});
