import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import NeuralTreeCard from './NeuralTreeCard';
import { fetch24hStats } from '../hooks/useLiveMarket';

vi.mock('../hooks/useLiveMarket', () => ({
  BINANCE_MAP: { BTCUSD: 'BTCUSDT', EURUSD: 'EURUSDT' },
  fetch24hStats: vi.fn(),
}));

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
  vi.clearAllMocks();
});

async function render(props) {
  await act(async () => { root.render(<NeuralTreeCard {...props} />); });
}

describe('NeuralTreeCard', () => {
  it('shows current subtree signals and opens the selected subtree', async () => {
    fetch24hStats.mockResolvedValue({ BTCUSD: { price: 100, changePct: 2 } });
    const onOpenTree = vi.fn();
    const onOpenSubtree = vi.fn();
    await render({ onOpenTree, onOpenSubtree });

    const tiles = [...container.querySelectorAll('.tiles button')];
    expect(tiles.map((b) => b.querySelector('.name').textContent)).toEqual([
      'Crypto', 'Forex', 'Commodities', 'Indices', 'Momentum', 'Risk',
    ]);
    expect(tiles[0].textContent).toContain('COMPRA +2.0%');
    expect(tiles[1].textContent).toContain('No signal');

    await act(async () => tiles[1].click());
    expect(onOpenSubtree).toHaveBeenCalledWith('forex');
    await act(async () => container.querySelector('.cta').click());
    expect(onOpenTree).toHaveBeenCalledTimes(1);
  });

  it('falls back to the full tree and does not invent signals without data', async () => {
    fetch24hStats.mockResolvedValue({});
    const onOpenTree = vi.fn();
    await render({ onOpenTree });
    expect(container.textContent).not.toMatch(/COMPRA \+|VENTA -/);
    await act(async () => container.querySelector('.tiles button').click());
    expect(onOpenTree).toHaveBeenCalledTimes(1);
  });
});
