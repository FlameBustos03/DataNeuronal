import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import VbtBacktestPanel from './VbtBacktestPanel';

const metrics = (over = {}) => ({
  total_return: 0.05, max_drawdown: -0.1, sharpe: 1.2, trades: 4, open_trades: 0, win_rate: 0.5, fees_paid: 0.002, bars: 100, ...over,
});

const payload = {
  ok: true,
  available: true,
  engine: 'vectorbt',
  symbol: 'BTCUSD',
  strategy: 'sma_cross',
  feed: 'LIVE',
  fees_pct: 0.1,
  bars_closed: 731,
  split: { train_pct: 0.7, train_bars: 511, test_bars: 220 },
  selected: { params: { fast: 20, slow: 100 }, train: metrics(), test: metrics({ total_return: -0.03, sharpe: -0.4 }) },
  buy_hold: { train: metrics(), test: metrics({ total_return: 0.2 }), full: metrics() },
  grid: {
    mode: true,
    combos: 2,
    results: [
      { params: { fast: 20, slow: 100 }, train: metrics(), test: metrics() },
      { params: { fast: 5, slow: 30 }, train: metrics({ sharpe: 0.1 }), test: metrics() },
    ],
  },
  equity_curve: [
    { i: 0, t: '2024-01-01T00:00:00', equity: 1, buy_hold: 1, drawdown: 0, segment: 'train' },
    { i: 1, t: '2024-01-02T00:00:00', equity: 1.02, buy_hold: 1.01, drawdown: 0, segment: 'train' },
    { i: 2, t: '2024-01-03T00:00:00', equity: 0.99, buy_hold: 1.03, drawdown: -0.03, segment: 'test' },
  ],
  execution: 'Señal al cierre de la vela t, ejecutada al cierre de la vela t+1.',
};

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver = globalThis.ResizeObserver || ResizeObserverStub;

let container;
let root;

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

async function render(props = {}) {
  await act(async () => { root.render(<VbtBacktestPanel symbol="BTCUSD" {...props} />); });
  await act(async () => { await Promise.resolve(); });
}

function setValue(el, value) {
  const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
  el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
}

const byLabel = (text) => {
  const label = [...container.querySelectorAll('label')].find((l) => l.textContent === text);
  return label ? container.ownerDocument.getElementById(label.htmlFor) : null;
};

describe('VbtBacktestPanel', () => {
  it('loads defaults and shows metrics, out-of-sample column, baseline and LIVE badge', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => payload });
    vi.stubGlobal('fetch', fetchMock);
    await render();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const url = fetchMock.mock.calls[0][0];
    expect(url).toContain('/analysis/vbt-backtest?');
    expect(url).toContain('symbol=BTCUSD');
    expect(url).toContain('fast=10');
    const text = container.textContent;
    expect(text).toContain('Fuera de muestra');
    expect(text).toContain('B&H fuera de muestra');
    expect(text).toContain('SMA 20/100');
    expect(text).toContain('LIVE');
    expect(container.querySelector('[aria-label="Curva de capital de la estrategia y buy and hold"]')).toBeTruthy();
    expect(container.querySelector('[aria-label="Drawdown de la estrategia"]')).toBeTruthy();
    expect(container.querySelector('[aria-label="Grid results"]')).toBeTruthy();
  });

  it('shows DELAYED for Yahoo symbols', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ ...payload, feed: 'DELAYED', symbol: 'SPY' }) }));
    await render({ symbol: 'SPY' });
    expect(container.textContent).toContain('DELAYED');
    expect(container.textContent).not.toContain('LIVE');
  });

  it('blocks submission and shows an error when fast >= slow', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => payload });
    vi.stubGlobal('fetch', fetchMock);
    await render();
    await act(async () => { setValue(byLabel('SMA rápida'), '50'); });
    expect(container.textContent).toContain('La SMA rápida debe ser menor que la lenta.');
    const button = [...container.querySelectorAll('button')].find((b) => b.type === 'submit');
    expect(button.disabled).toBe(true);
    await act(async () => { container.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('rejects out-of-range fees and windows', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => payload }));
    await render();
    await act(async () => { setValue(byLabel('Comisión %/lado'), '2'); });
    expect(container.textContent).toContain('Comisión: fuera de rango (0-1).');
    await act(async () => { setValue(byLabel('SMA lenta'), '300'); });
    expect(container.textContent).toContain('SMA lenta: fuera de rango (2-250).');
  });

  it('shows the backend error message on 400', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => payload })
      .mockResolvedValueOnce({ ok: false, status: 400, json: async () => ({ error: 'Parámetro fees fuera de rango (0-1).' }) });
    vi.stubGlobal('fetch', fetchMock);
    await render();
    await act(async () => {
      container.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    await act(async () => { await Promise.resolve(); });
    expect(container.querySelector('[role="alert"]').textContent).toContain('fuera de rango');
  });

  it('shows a loading state while the request is pending', async () => {
    let resolve;
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(new Promise((r) => { resolve = r; })));
    await render();
    expect(container.textContent).toContain('Ejecutando backtest VectorBT…');
    await act(async () => { resolve({ ok: true, status: 200, json: async () => payload }); });
    expect(container.textContent).not.toContain('Ejecutando backtest VectorBT…');
  });

  it('shows the insufficient-history message', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ available: false, message: 'Historial insuficiente: 10 velas cerradas.' }) }));
    await render();
    expect(container.textContent).toContain('Historial insuficiente');
  });

  it('switches to RSI grid inputs', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => payload }));
    await render();
    await act(async () => { setValue(byLabel('Estrategia'), 'rsi_reversion'); });
    expect(byLabel('Ventana RSI')).toBeTruthy();
    const checkbox = container.querySelector('input[type="checkbox"]');
    await act(async () => { checkbox.click(); });
    expect(byLabel('RSI inferior (rejilla)')).toBeTruthy();
  });
});
