import { describe, it, expect, vi } from 'vitest';
import {
  cleanText,
  sanitizeFearLabel,
  formatFreshness,
  classifyFearLevel,
  fetchFearWorld,
  fetchFearCountry,
  fetchFearTopics,
} from './fearApi';

describe('fearApi helpers', () => {
  it('never allows LIVE as a fear label', () => {
    expect(sanitizeFearLabel('LIVE')).toBe('CONTEXT');
    expect(sanitizeFearLabel('live')).toBe('CONTEXT');
    expect(sanitizeFearLabel('DAILY')).toBe('DAILY');
    expect(sanitizeFearLabel('CONTEXT')).toBe('CONTEXT');
    expect(sanitizeFearLabel('unknown', 'DAILY')).toBe('DAILY');
  });

  it('strips control characters and caps untrusted text', () => {
    expect(cleanText('  MX\u0000\u0007  ')).toBe('MX');
    expect(cleanText('a'.repeat(200), 20)).toHaveLength(20);
  });

  it('formats freshness in human-readable units', () => {
    expect(formatFreshness(45)).toBe('45s');
    expect(formatFreshness(300)).toBe('5m');
    expect(formatFreshness(3900)).toBe('1h 5m');
    expect(formatFreshness(90000)).toBe('1d 1h');
    expect(formatFreshness(null)).toBe('—');
  });

  it('classifies fear levels with non-color symbol and text cues', () => {
    expect(classifyFearLevel(1.5)).toMatchObject({ key: 'high', symbol: '▲', tone: 'sell' });
    expect(classifyFearLevel(0.4)).toMatchObject({ key: 'elevated', symbol: '△', tone: 'warning' });
    expect(classifyFearLevel(0.0)).toMatchObject({ key: 'neutral', symbol: '◆', tone: 'primary' });
    expect(classifyFearLevel(-0.8)).toMatchObject({ key: 'calm', symbol: '▼', tone: 'buy' });
    expect(classifyFearLevel(null, true)).toMatchObject({ key: 'none', symbol: '○', tone: 'muted' });
  });
});

describe('fearApi endpoints', () => {
  it('fetches /api/fear/world and sanitizes labels', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        label: 'LIVE', // even if mislabeled upstream, client downgrades
        index_label: 'DAILY',
        as_of: '2027-01-01T03:00:00Z',
        freshness_s: 120,
        sources: ['gdelt_gkg'],
        date: '2027-01-01',
        topic: 'inflation',
        total: 1,
        countries: [
          {
            iso: 'us',
            name: 'United States',
            topic: 'inflation',
            date: '2027-01-01',
            fear_index: 1.25,
            n_docs: 210,
            label: 'LIVE',
            low_confidence: false,
          },
        ],
      }),
    });

    const data = await fetchFearWorld({ topic: 'inflation', fetcher });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0][0]).toContain('/fear/world?topic=inflation');
    expect(data.label).toBe('CONTEXT');
    expect(data.countries[0].iso).toBe('US');
    expect(data.countries[0].label).toBe('DAILY');
  });

  it('rejects invalid ISO codes before fetching country or topics', async () => {
    const fetcher = vi.fn();
    await expect(fetchFearCountry('../etc', { fetcher })).rejects.toThrow(/Invalid ISO/);
    await expect(fetchFearTopics('USA', { fetcher })).rejects.toThrow(/Invalid ISO/);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('fetches /api/fear/country/<iso> and /api/fear/topics', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        label: 'CONTEXT',
        as_of: '2027-01-01T03:00:00Z',
        freshness_s: 60,
        sources: ['gdelt_gkg'],
        iso: 'MX',
        name: 'Mexico',
        series: [{ iso: 'MX', date: '2027-01-01', fear_index: 0.3, n_docs: 18, label: 'DAILY' }],
        topics: [{ topic: 'inflation', fear_index: 0.5, n_docs: 8, label: 'DAILY', keywords: ['cpi'] }],
      }),
    });

    const c = await fetchFearCountry('mx', { topic: 'ALL', fetcher });
    expect(c.iso).toBe('MX');
    expect(c.series).toHaveLength(1);

    const t = await fetchFearTopics('mx', { fetcher });
    expect(t.topics[0].topic).toBe('inflation');
    expect(t.topics[0].keywords).toEqual(['cpi']);
  });
});
