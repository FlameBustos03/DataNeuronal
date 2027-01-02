import { curvePath, formatRate, formatSpread, macroStatusLabel } from './macroPanel';

describe('macro panel', () => {
  it('formats published rates and leaves gaps empty', () => {
    expect(formatRate(4.125)).toBe('4.13%');
    expect(formatRate(null)).toBe('—');
    expect(formatSpread(-0.3)).toBe('-0.30 pp');
  });

  it('draws a curve only when two real points exist', () => {
    expect(curvePath([{ rate: 4.1 }])).toBe('');
    const path = curvePath([
      { rate: 3.5 },
      { rate: 4.0 },
      { rate: 4.2 },
    ]);
    expect(path.startsWith('M')).toBe(true);
    expect(path.includes('L')).toBe(true);
  });

  it('labels the feed as context status, not LIVE', () => {
    expect(macroStatusLabel('ok')).toBe('OPENBB');
    expect(macroStatusLabel('openbb_down')).toBe('OPENBB OFF');
    expect(macroStatusLabel('ok')).not.toBe('LIVE');
  });
});
