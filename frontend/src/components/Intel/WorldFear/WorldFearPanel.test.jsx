import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import WorldFearPanel from './WorldFearPanel';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function makeMockApi(overrides = {}) {
  return {
    fetchFearWorld: vi.fn().mockResolvedValue({
      label: 'CONTEXT',
      index_label: 'DAILY',
      as_of: '2027-01-01T03:00:00Z',
      freshness_s: 180,
      sources: ['gdelt_gkg'],
      date: '2027-01-01',
      topic: 'ALL',
      total: 2,
      countries: [
        {
          iso: 'US',
          name: 'United States',
          topic: 'ALL',
          date: '2027-01-01',
          fear_index: 1.35,
          n_docs: 253,
          label: 'DAILY',
          low_confidence: false,
        },
        {
          iso: 'MX',
          name: 'Mexico',
          topic: 'ALL',
          date: '2027-01-01',
          fear_index: -0.45,
          n_docs: 18,
          label: 'DAILY',
          low_confidence: false,
        },
      ],
    }),
    fetchFearCountry: vi.fn().mockImplementation(async (iso) => ({
      label: 'CONTEXT',
      index_label: 'DAILY',
      as_of: '2027-01-01T03:00:00Z',
      freshness_s: 180,
      sources: ['gdelt_gkg'],
      iso,
      name: iso === 'MX' ? 'Mexico' : 'United States',
      topic: 'ALL',
      from: '2026-12-28',
      to: '2027-01-01',
      total: 2,
      series: [
        {
          iso,
          name: iso === 'MX' ? 'Mexico' : 'United States',
          topic: 'ALL',
          date: '2026-12-31',
          fear_index: 0.2,
          n_docs: 120,
          label: 'DAILY',
          low_confidence: false,
        },
        {
          iso,
          name: iso === 'MX' ? 'Mexico' : 'United States',
          topic: 'ALL',
          date: '2027-01-01',
          fear_index: iso === 'MX' ? -0.45 : 1.35,
          n_docs: iso === 'MX' ? 18 : 253,
          label: 'DAILY',
          low_confidence: false,
        },
      ],
    })),
    fetchFearTopics: vi.fn().mockImplementation(async (iso) => ({
      label: 'CONTEXT',
      index_label: 'DAILY',
      as_of: '2027-01-01T03:00:00Z',
      freshness_s: 180,
      sources: ['gdelt_gkg'],
      iso,
      date: '2027-01-01',
      total: 1,
      topics: [
        {
          topic: 'inflation',
          fear_index: 0.9,
          n_docs: 44,
          label: 'DAILY',
          low_confidence: false,
          keywords: ['inflation', 'cpi'],
        },
      ],
    })),
    ...overrides,
  };
}

describe('WorldFearPanel (DN-18)', () => {
  let container;
  let root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('consumes all three fear endpoints and never renders LIVE labels', async () => {
    const api = makeMockApi();
    await act(async () => {
      root.render(<WorldFearPanel api={api} />);
    });

    expect(api.fetchFearWorld).toHaveBeenCalledWith(
      expect.objectContaining({ topic: 'ALL' })
    );
    expect(api.fetchFearCountry).toHaveBeenCalledWith(
      'US',
      expect.objectContaining({ topic: 'ALL' })
    );
    expect(api.fetchFearTopics).toHaveBeenCalledWith('US', expect.any(Object));

    const text = container.textContent || '';
    expect(text).toContain('DAILY');
    expect(text).toContain('CONTEXT');
    expect(text).toContain('2027-01-01 03:00:00 UTC');
    expect(text).toContain('3m');
    expect(text).toContain('271');
    expect(text).toContain('United States');
    expect(text).toContain('▲');
    expect(text).toContain('▼');
    expect(text).not.toMatch(/\bLIVE\b/);
    expect(container.querySelector('svg[role="img"]')).not.toBeNull();
  });

  it('provides an accessible table alternative to the map and switches countries', async () => {
    const api = makeMockApi();
    await act(async () => {
      root.render(<WorldFearPanel api={api} />);
    });

    const buttons = Array.from(container.querySelectorAll('button'));
    const tableBtn = buttons.find((b) => b.textContent?.includes('Tabla'));
    expect(tableBtn).toBeTruthy();

    await act(async () => {
      tableBtn.click();
    });

    const tables = container.querySelectorAll('table');
    expect(tables.length).toBeGreaterThanOrEqual(2);
    expect(tables[0].querySelector('caption')).not.toBeNull();
    expect(tables[0].querySelectorAll('th[scope="col"]').length).toBeGreaterThanOrEqual(5);

    const mxBtn = Array.from(tables[0].querySelectorAll('button')).find((b) =>
      b.textContent?.includes('MX')
    );
    expect(mxBtn).toBeTruthy();
    await act(async () => {
      mxBtn.click();
    });

    expect(api.fetchFearCountry).toHaveBeenCalledWith(
      'MX',
      expect.objectContaining({ topic: 'ALL' })
    );
    expect(api.fetchFearTopics).toHaveBeenCalledWith('MX', expect.any(Object));
  });

  it('re-fetches with selected topic when topic filter changes', async () => {
    const api = makeMockApi();
    await act(async () => {
      root.render(<WorldFearPanel api={api} />);
    });

    const select = container.querySelector('#wf-topic-select');
    expect(select).not.toBeNull();
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(
        window.HTMLSelectElement.prototype,
        'value'
      ).set;
      setter.call(select, 'inflation');
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });

    expect(api.fetchFearWorld).toHaveBeenLastCalledWith(
      expect.objectContaining({ topic: 'inflation' })
    );
  });

  it('renders error state with retry button and recovers to empty state on retry', async () => {
    const api = makeMockApi({
      fetchFearWorld: vi
        .fn()
        .mockRejectedValueOnce(new Error('Backend offline'))
        .mockResolvedValueOnce({
          label: 'CONTEXT',
          index_label: 'DAILY',
          as_of: '2027-01-01T03:00:00Z',
          freshness_s: 60,
          sources: ['gdelt_gkg'],
          date: '2027-01-01',
          topic: 'ALL',
          total: 0,
          countries: [],
        }),
    });

    await act(async () => {
      root.render(<WorldFearPanel api={api} />);
    });

    const alert = container.querySelector('[role="alert"]');
    expect(alert).not.toBeNull();
    expect(alert.textContent).toContain('Backend offline');

    const retryBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Reintentar')
    );
    expect(retryBtn).toBeTruthy();

    await act(async () => {
      retryBtn.click();
    });

    expect(container.textContent).toContain('No hay registros diarios de miedo');
  });

  it('escapes untrusted API text instead of injecting HTML', async () => {
    const payload = '<img src=x onerror=alert(1)>';
    const api = makeMockApi({
      fetchFearWorld: vi.fn().mockResolvedValue({
        label: 'CONTEXT',
        index_label: 'DAILY',
        as_of: '2027-01-01T03:00:00Z',
        freshness_s: 30,
        sources: [payload],
        date: '2027-01-01',
        topic: 'ALL',
        total: 1,
        countries: [
          {
            iso: 'US',
            name: payload,
            topic: 'ALL',
            date: '2027-01-01',
            fear_index: 0.1,
            n_docs: 10,
            label: 'DAILY',
            low_confidence: false,
          },
        ],
      }),
      fetchFearTopics: vi.fn().mockResolvedValue({
        label: 'CONTEXT',
        index_label: 'DAILY',
        as_of: '2027-01-01T03:00:00Z',
        freshness_s: 30,
        sources: ['gdelt_gkg'],
        iso: 'US',
        date: '2027-01-01',
        total: 1,
        topics: [
          {
            topic: 'inflation',
            fear_index: 0.1,
            n_docs: 5,
            label: 'DAILY',
            low_confidence: false,
            keywords: [payload],
          },
        ],
      }),
    });

    await act(async () => {
      root.render(<WorldFearPanel api={api} />);
    });

    expect(container.querySelector('img')).toBeNull();
    expect(container.textContent).toContain(payload);
  });
});
