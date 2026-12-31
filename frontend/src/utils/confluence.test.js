import { evaluateConfluence, sideFromAction, emptyConfluence } from './confluence';
import { publishConfluence, getConfluence, clearConfluence, listConfluence } from './confluenceBus';

describe('confluence engine', () => {
  it('returns COMPRA when blocks align bullish without mix', () => {
    const v = evaluateConfluence(
      {
        breakout: { label: 'Breakout', score: 2, summary: 'ruptura alcista' },
        sr: { label: 'S/R', score: 1.2, summary: 'rebote en soporte' },
      },
      { action: 'COMPRA', confidence: 70 },
      { symbol: 'BTCUSD', origin: 'chart', lastPrice: 64000 }
    );
    expect(v.action).toBe('COMPRA');
    expect(v.tone).toBe('up');
    expect(v.score100).toBeGreaterThan(50);
    expect(v.reasons.length).toBeGreaterThan(0);
    expect(v.reasons.length).toBeLessThanOrEqual(5);
    expect(v.invalidation).toMatch(/COMPRA/i);
    expect(v.symbol).toBe('BTCUSD');
  });

  it('returns SEÑALES MIXTAS when bull and bear blocks both fire', () => {
    const v = evaluateConfluence({
      breakout: { label: 'Breakout', score: 1.5, summary: 'ruptura' },
      choch: { label: 'CHoCH', score: -1.4, summary: 'cambio bajista' },
    });
    expect(v.action).toBe('SEÑALES MIXTAS');
    expect(v.mixed).toBe(true);
    expect(v.invalidation).toMatch(/espera alineación/i);
  });

  it('maps action to paper side', () => {
    expect(sideFromAction('COMPRA')).toBe('BUY');
    expect(sideFromAction('VENTA')).toBe('SELL');
    expect(sideFromAction('ESPERAR')).toBeUndefined();
    expect(sideFromAction('SEÑALES MIXTAS')).toBeUndefined();
  });

  it('empty confluence is honest', () => {
    const v = emptyConfluence('ETHUSD', 'tree');
    expect(v.insufficient).toBe(true);
    expect(v.action).toBe('ESPERAR');
    expect(v.symbol).toBe('ETHUSD');
  });
});

describe('confluence bus', () => {
  beforeEach(() => clearConfluence());

  it('keeps a single verdict per symbol', () => {
    publishConfluence({ symbol: 'BTCUSD', action: 'COMPRA', origin: 'chart', updatedAt: Date.now() });
    publishConfluence({ symbol: 'BTCUSD', action: 'VENTA', origin: 'screener', updatedAt: Date.now() });
    expect(getConfluence('BTCUSD').action).toBe('COMPRA');
    expect(listConfluence()).toHaveLength(1);
  });

  it('does not let another timeframe overwrite the chart verdict', () => {
    publishConfluence({
      symbol: 'BTCUSD',
      action: 'VENTA',
      origin: 'chart',
      interval: '1m',
      updatedAt: Date.now(),
    });
    publishConfluence({
      symbol: 'BTCUSD',
      action: 'ESPERAR',
      origin: 'quant',
      interval: '15m',
      updatedAt: Date.now(),
    });
    expect(getConfluence('BTCUSD').action).toBe('VENTA');
    expect(getConfluence('BTCUSD').interval).toBe('1m');
  });

  it('lets Quant overwrite a weaker origin', () => {
    publishConfluence({ symbol: 'SOLUSD', action: 'ESPERAR', origin: 'screener', updatedAt: Date.now() - 1000 });
    publishConfluence({ symbol: 'SOLUSD', action: 'VENTA', origin: 'quant', updatedAt: Date.now() });
    expect(getConfluence('solusd').action).toBe('VENTA');
  });
});
