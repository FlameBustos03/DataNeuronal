import { formatBacktestPct, toneOfReturn } from './backtestFormat';

describe('backtestFormat', () => {
  it('formats signed percents', () => {
    expect(formatBacktestPct(0.1234)).toBe('+12.34%');
    expect(formatBacktestPct(-0.05)).toBe('-5.00%');
  });
  it('tones returns', () => {
    expect(toneOfReturn(0.1)).toBe('up');
    expect(toneOfReturn(-0.1)).toBe('down');
    expect(toneOfReturn(0)).toBe('neutral');
  });
});
