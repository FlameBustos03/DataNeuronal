import { evaluateRule, crossTypeFor, describeRule, alertPriceLines } from './alertEngine';

describe('alertEngine', () => {
  const base = { id: 1, symbol: 'BTCUSD', state: 'active', muted: false };

  it('picks cross direction from target vs last price', () => {
    expect(crossTypeFor(70000, 65000)).toBe('price_above');
    expect(crossTypeFor(60000, 65000)).toBe('price_below');
  });

  it('fires price crosses only on the right side', () => {
    const up = { ...base, type: 'price_above', threshold: 66000 };
    expect(evaluateRule(up, { ticker: { price: 65900 } })).toBe(false);
    expect(evaluateRule(up, { ticker: { price: 66000 } })).toBe(true);
    const down = { ...base, type: 'price_below', threshold: 64000 };
    expect(evaluateRule(down, { ticker: { price: 64100 } })).toBe(false);
    expect(evaluateRule(down, { ticker: { price: 63990 } })).toBe(true);
  });

  it('never fires muted, triggered or data-less rules', () => {
    const rule = { ...base, type: 'price_above', threshold: 1 };
    expect(evaluateRule({ ...rule, muted: true }, { ticker: { price: 5 } })).toBe(false);
    expect(evaluateRule({ ...rule, state: 'triggered' }, { ticker: { price: 5 } })).toBe(false);
    expect(evaluateRule({ ...base, type: 'breakout' }, { ticker: { price: 5 } })).toBe(false);
    expect(evaluateRule({ ...base, type: 'rsi_ob', threshold: 70 }, { ticker: { price: 5 } })).toBe(false);
  });

  it('uses 24h book for breakouts and % moves', () => {
    expect(evaluateRule({ ...base, type: 'breakout' }, { ticker: { price: 101 }, stats: { high: 100, low: 90 } })).toBe(true);
    expect(evaluateRule({ ...base, type: 'pct_move', threshold: 3 }, { ticker: { price: 1, changePct: -3.2 } })).toBe(true);
    expect(evaluateRule({ ...base, type: 'pct_move', threshold: 3 }, { ticker: { price: 1, changePct: 2.9 } })).toBe(false);
  });

  it('draws only armed price alerts of the active symbol', () => {
    const rules = [
      { ...base, id: 1, type: 'price_above', threshold: 70000 },
      { ...base, id: 2, type: 'price_below', threshold: 60000, muted: true },
      { ...base, id: 3, type: 'pct_move', threshold: 2 },
      { ...base, id: 4, symbol: 'ETHUSD', type: 'price_above', threshold: 3000 },
    ];
    expect(alertPriceLines(rules, 'BTCUSD').map((l) => l.price)).toEqual([70000]);
    expect(describeRule(rules[0])).toContain('cruza arriba');
  });
});
