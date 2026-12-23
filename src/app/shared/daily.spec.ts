import { fillDays, niceCeiling } from './daily';

describe('daily downloads', () => {
  it('fills the days that the registry leaves out', () => {
    const days = fillDays([{ date: '2026-12-20', downloads: 4 }], 3, new Date('2026-12-21T01:00:00Z'));
    expect(days).toEqual([
      { date: '2026-12-19', downloads: 0 },
      { date: '2026-12-20', downloads: 4 },
      { date: '2026-12-21', downloads: 0 },
    ]);
  });

  it('rounds the axis up', () => {
    expect([0, 1, 3, 7, 11, 200, 201].map(niceCeiling)).toEqual([1, 1, 5, 10, 20, 200, 500]);
  });
});
