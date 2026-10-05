import { runScreener, setupTag } from './screener';
import { publishConfluence, clearConfluence } from './confluenceBus';

describe('screener', () => {
  const stats = {
    BTCUSD: { changePct: 6.2, price: 64000, volumeQuote: 9e9, high: 64100, low: 60000 },
    ETHUSD: { changePct: -6.1, price: 2400, volumeQuote: 1e9, high: 2600, low: 2390 },
    SOLUSD: { changePct: 1.1, price: 140, volumeQuote: 2e8, high: 142, low: 138 },
  };

  beforeEach(() => clearConfluence());

  it('tags breakout and oversold from 24h book', () => {
    const all = runScreener(stats, 'all');
    expect(all.rows.length).toBe(3);
    const btc = all.rows.find((r) => r.symbol === 'BTCUSD');
    expect(btc.tags).toContain('overbought');
    expect(setupTag(btc)).toBeTruthy();
    const eth = all.rows.find((r) => r.symbol === 'ETHUSD');
    expect(eth.tags).toContain('oversold');
  });

  it('filters confluence COMPRA from the shared bus', () => {
    publishConfluence({ symbol: 'BTCUSD', action: 'COMPRA', origin: 'quant', score100: 72, updatedAt: Date.now() });
    const hits = runScreener(stats, 'compra');
    expect(hits.rows.map((r) => r.symbol)).toContain('BTCUSD');
    expect(hits.rows[0].confluence.action).toBe('COMPRA');
  });

  it('uses Wilder RSI from candles instead of 24h proxy', () => {
    const closes = [];
    let px = 100;
    for (let i = 0; i < 40; i += 1) {
      px *= 0.97;
      closes.push({ x: i, y: [px, px, px, px] });
    }
    const all = runScreener(stats, 'all', { candlesBySymbol: { ETHUSD: closes } });
    const eth = all.rows.find((r) => r.symbol === 'ETHUSD');
    expect(eth.rsiLive).toBe(true);
    expect(eth.rsi).toBeLessThan(30);
    expect(eth.tags).toContain('oversold');
    expect(eth.tags).toContain('rsi');
  });
});
