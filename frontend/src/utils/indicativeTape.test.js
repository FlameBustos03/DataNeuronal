import { seedPrice, stepIndicative } from './indicativeTape';

describe('indicativeTape', () => {
  it('seeds known ETFs with a positive last', () => {
    expect(seedPrice('SPY')).toBeGreaterThan(100);
    expect(seedPrice('QQQ')).toBeGreaterThan(100);
    expect(seedPrice('GLD')).toBeGreaterThan(10);
    expect(seedPrice('SPYM')).toBeGreaterThan(50);
    expect(seedPrice('SPLG')).toBe(seedPrice('SPYM'));
  });

  it('ticks without going non-positive', () => {
    let p = seedPrice('IWM');
    for (let i = 0; i < 40; i += 1) p = stepIndicative(p, 'IWM', i);
    expect(p).toBeGreaterThan(0);
  });
});
