import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';

const BASE = 'http://localhost:5001/api/finnhub';
const ok = (data) => ({ ok: true, status: 200, json: async () => data });

describe('Finnhub backend proxy', () => {
  let fetchMock;

  beforeEach(() => {
    vi.resetModules();
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reads only availability from the backend', async () => {
    fetchMock.mockResolvedValue(ok({ enabled: true }));
    const p = await import('./providers');
    expect(p.finnhubKey).toBeUndefined();
    await expect(p.loadFinnhubStatus()).resolves.toBe(true);
    await expect(p.loadFinnhubStatus()).resolves.toBe(true);
    expect(p.hasFinnhub()).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(BASE + '/status');
  });

  it('builds backend URLs without credentials', async () => {
    const p = await import('./providers');
    const url = p.finnhubUrl('quote', { symbol: 'BRK.B' });
    expect(url).toBe(BASE + '/quote?symbol=BRK.B');
    expect(url).not.toContain('token');
  });

  it('loads calendar data through the backend', async () => {
    fetchMock.mockImplementation(async (url) => {
      if (url === BASE + '/status') return ok({ enabled: true });
      if (url.startsWith(BASE + '/calendar/economic?')) {
        return ok({ economicCalendar: [{ time: '2027-01-02T12:00:00Z', event: 'CPI' }] });
      }
      if (url.startsWith(BASE + '/calendar/earnings?')) {
        return ok({ earningsCalendar: [{ date: '2027-01-03', symbol: 'SPY' }] });
      }
      throw new Error('Unexpected URL: ' + url);
    });
    const { fetchFinnhubCalendar } = await import('./calendarFeed');
    const result = await fetchFinnhubCalendar(new Date('2027-01-01T12:00:00'));
    expect(result.source).toBe('finnhub');
    expect(result.events).toHaveLength(2);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    for (const [url] of fetchMock.mock.calls) {
      expect(url.startsWith(BASE + '/')).toBe(true);
      expect(url).not.toContain('token=');
    }
  });

  it('falls back to sample data when disabled or unavailable', async () => {
    fetchMock.mockResolvedValue(ok({ enabled: false }));
    let calendar = await import('./calendarFeed');
    expect((await calendar.fetchFinnhubCalendar()).source).toBe('sample');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    vi.resetModules();
    fetchMock.mockReset();
    fetchMock.mockRejectedValue(new Error('offline'));
    calendar = await import('./calendarFeed');
    expect((await calendar.fetchFinnhubCalendar()).source).toBe('sample');
    fetchMock.mockResolvedValue(ok({ enabled: true }));
    const p = await import('./providers');
    await expect(p.loadFinnhubStatus()).resolves.toBe(true);
  });
});
