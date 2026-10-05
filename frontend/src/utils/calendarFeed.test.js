import {
  buildSampleCalendar,
  countdownTo,
  filterCalendar,
  isSameDay,
} from './calendarFeed';

describe('calendar feed', () => {
  const now = new Date('2026-08-31T12:00:00');

  it('builds an honest SAMPLE week', () => {
    const cal = buildSampleCalendar(now);
    expect(cal.length).toBeGreaterThan(5);
    expect(cal.every((e) => e.source === 'sample')).toBe(true);
    expect(cal.some((e) => e.kind === 'macro')).toBe(true);
    expect(cal.some((e) => e.kind === 'earnings')).toBe(true);
  });

  it('filters today vs week and macro vs earnings', () => {
    const cal = buildSampleCalendar(now);
    const today = filterCalendar(cal, { range: 'today' }, now);
    expect(today.every((e) => isSameDay(e.at, now))).toBe(true);
    const earn = filterCalendar(cal, { range: 'week', kind: 'earnings' }, now);
    expect(earn.every((e) => e.kind === 'earnings')).toBe(true);
  });

  it('countdown labels future events', () => {
    const c = countdownTo(now.getTime() + 90 * 60 * 1000, now.getTime());
    expect(c.overdue).toBe(false);
    expect(c.label).toMatch(/h/);
  });
});
