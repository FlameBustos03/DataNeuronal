import {
  APP_TZ,
  chartTimeToDate,
  formatLocalTime,
  chartTickMarkFormatter,
  formatChartCrosshairTime,
} from './localTime';

describe('localTime (America/Monterrey)', () => {
  it('exports Monterrey timezone', () => {
    expect(APP_TZ).toBe('America/Monterrey');
  });

  it('formats a known UTC instant into Monterrey wall clock', () => {
    // 2026-10-05T23:03:00Z → 17:03 in America/Monterrey (UTC-6)
    const ms = Date.parse('2026-10-05T23:03:00.000Z');
    const label = formatLocalTime(ms, { withSeconds: false, hour12: false });
    expect(label).toMatch(/17:03/);
  });

  it('chart unix seconds use Monterrey for tick marks', () => {
    const unix = Math.floor(Date.parse('2026-10-05T23:20:00.000Z') / 1000);
    const tick = chartTickMarkFormatter(unix, 3); // Time
    expect(tick).toMatch(/17:20/);
    const cross = formatChartCrosshairTime(unix);
    expect(cross).toMatch(/17:20|5:20/);
  });

  it('chartTimeToDate accepts BusinessDay', () => {
    const d = chartTimeToDate({ year: 2026, month: 10, day: 5 });
    expect(d.getUTCFullYear()).toBe(2026);
  });
});
