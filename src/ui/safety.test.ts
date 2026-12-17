import { hasEmergencyInfo, hazardLines, missingEmergency, positionMessage } from './safety';

describe('missingEmergency', () => {
  test('lists what a crew would need and does not have', () => {
    expect(missingEmergency({})).toEqual(['radio channel', 'muster point', 'evacuation route', 'nearest hospital']);
    expect(missingEmergency({ radioChannel: '  ', evacRoute: 'South road', musterPoint: [-122, 54] })).toEqual(['radio channel', 'nearest hospital']);
  });

  test('nothing missing', () => {
    expect(missingEmergency({ radioChannel: 'Ch 4', musterPoint: [-122, 54], evacRoute: 'South', nearestHospital: 'PG' })).toEqual([]);
  });
});

describe('hazardLines', () => {
  const pin = (kind: string, note?: string) => ({ pin: { kind, note, author: 'Kai' } });

  test('plan hazards first, then open hazard pins from the crew; other pins stay out', () => {
    expect(hazardLines([{ note: 'Wasps at cache 2' }], [pin('hazard', 'Bear'), pin('cache-low'), pin('hazard')] as never)).toEqual([
      'Wasps at cache 2',
      'Bear (Kai)',
      'Hazard flagged by Kai',
    ]);
  });

  test('an unnamed plan hazard still shows', () => {
    expect(hazardLines([{ note: ' ' }], [])).toEqual(['Hazard marked on the map']);
  });
});

describe('positionMessage', () => {
  test('block, coordinates and accuracy', () => {
    expect(positionMessage('Cedar 07', [-122.5, 54.25], 6.4)).toBe('My position on Cedar 07: 54.25000, -122.50000 (±6 m)');
    expect(positionMessage('Cedar 07', [-122.5, 54.25], null)).toBe('My position on Cedar 07: 54.25000, -122.50000');
  });
});

describe('hasEmergencyInfo', () => {
  it('is false for a new block and blank text', () => {
    expect(hasEmergencyInfo(undefined)).toBe(false);
    expect(hasEmergencyInfo({})).toBe(false);
    expect(hasEmergencyInfo({ radioChannel: '  ', notes: '' })).toBe(false);
  });
  it('is true once any detail is set', () => {
    expect(hasEmergencyInfo({ radioChannel: '4' })).toBe(true);
    expect(hasEmergencyInfo({ helipad: [-115, 55] })).toBe(true);
  });
});
