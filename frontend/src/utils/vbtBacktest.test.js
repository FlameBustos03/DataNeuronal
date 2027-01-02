import { describe, expect, it } from 'vitest';
import { VBT_DEFAULTS, validateVbtForm, formatPct } from './vbtBacktest';

const form = (over = {}) => ({ ...VBT_DEFAULTS, ...over });

describe('validateVbtForm', () => {
  it('accepts defaults and builds the query', () => {
    const r = validateVbtForm(form());
    expect(r.ok).toBe(true);
    expect(r.params).toMatchObject({ symbol: 'BTC', strategy: 'sma_cross', fast: '10', slow: '30', fees: '0.1', train_pct: '0.7' });
  });

  it.each([
    [{ fast: '2', slow: '3' }],
    [{ fast: '249', slow: '250' }],
    [{ fees: '0' }],
    [{ fees: '1' }],
    [{ trainPct: '50' }],
    [{ trainPct: '90' }],
    [{ symbol: 'btc-usd' }],
    [{ strategy: 'rsi_reversion', rsiLower: '1', rsiUpper: '99' }],
    [{ strategy: 'buy_hold' }],
    [{ interval: '1h', period: '2y' }],
  ])('accepts boundary %o', (over) => {
    expect(validateVbtForm(form(over)).ok).toBe(true);
  });

  it.each([
    [{ fast: '1' }, 'fast'],
    [{ fast: '251' }, 'fast'],
    [{ slow: '251' }, 'slow'],
    [{ fast: '10.5' }, 'fast'],
    [{ fast: 'abc' }, 'fast'],
    [{ fast: '-5' }, 'fast'],
    [{ fast: '40', slow: '20' }, 'fast'],
    [{ fast: '30', slow: '30' }, 'fast'],
    [{ fees: '-0.1' }, 'fees'],
    [{ fees: '1.01' }, 'fees'],
    [{ fees: 'abc' }, 'fees'],
    [{ fees: '1e-1' }, 'fees'],
    [{ trainPct: '49' }, 'trainPct'],
    [{ trainPct: '91' }, 'trainPct'],
    [{ symbol: 'BTC/USD' }, 'symbol'],
    [{ symbol: '' }, 'symbol'],
    [{ symbol: 'A'.repeat(16) }, 'symbol'],
    [{ strategy: 'macd' }, 'strategy'],
    [{ period: 'max' }, 'period'],
    [{ interval: '5m' }, 'interval'],
    [{ interval: '1h', period: '5y' }, 'period'],
    [{ strategy: 'rsi_reversion', rsiLower: '70', rsiUpper: '30' }, 'rsiLower'],
    [{ strategy: 'rsi_reversion', rsiLower: '0' }, 'rsiLower'],
    [{ strategy: 'rsi_reversion', rsiUpper: '100' }, 'rsiUpper'],
    [{ strategy: 'rsi_reversion', rsiWindow: '1' }, 'rsiWindow'],
  ])('rejects %o', (over, key) => {
    const r = validateVbtForm(form(over));
    expect(r.ok).toBe(false);
    expect(r.errors[key]).toBeTruthy();
    expect(r.params).toBeNull();
  });

  it('builds grid params and counts valid combos', () => {
    const r = validateVbtForm(form({ gridMode: true, fastGrid: '10,40', slowGrid: '20,50' }));
    expect(r.ok).toBe(true);
    expect(r.params.fast_grid).toBe('10,40');
    expect(r.params.fast).toBeUndefined();
    expect(r.combos).toBe(3);
  });

  it('caps the grid at 200 combos', () => {
    const fast = Array.from({ length: 20 }, (_, i) => i + 2).join(',');
    const slowOk = Array.from({ length: 10 }, (_, i) => i + 30).join(',');
    const slowBad = Array.from({ length: 11 }, (_, i) => i + 30).join(',');
    expect(validateVbtForm(form({ gridMode: true, fastGrid: fast, slowGrid: slowOk })).combos).toBe(200);
    const bad = validateVbtForm(form({ gridMode: true, fastGrid: fast, slowGrid: slowBad }));
    expect(bad.ok).toBe(false);
    expect(bad.errors.grid).toMatch(/200/);
  });

  it('rejects malformed grids', () => {
    expect(validateVbtForm(form({ gridMode: true, fastGrid: '5,,10' })).ok).toBe(false);
    expect(validateVbtForm(form({ gridMode: true, fastGrid: '5,5' })).errors.fastGrid).toMatch(/repetido/);
    expect(validateVbtForm(form({ gridMode: true, fastGrid: '' })).ok).toBe(false);
    expect(validateVbtForm(form({ gridMode: true, fastGrid: '100,200', slowGrid: '10,20' })).ok).toBe(false);
  });

  it('does not send strategy params for buy & hold', () => {
    const r = validateVbtForm(form({ strategy: 'buy_hold', fast: '999' }));
    expect(r.ok).toBe(true);
    expect(r.params.fast).toBeUndefined();
  });
});

describe('formatPct', () => {
  it('formats fractions and missing values', () => {
    expect(formatPct(0.1234)).toBe('+12.34%');
    expect(formatPct(-0.5)).toBe('-50.00%');
    expect(formatPct(null)).toBe('—');
  });
});
