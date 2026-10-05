import { mapCandles, buildIndicatorSeries, toUnix } from './chartView';

describe('chartView', () => {
  const candles = Array.from({ length: 40 }, (_, i) => ({
    x: 1_700_000_000_000 + i * 60_000,
    y: [100 + i * 0.1, 101 + i * 0.1, 99 + i * 0.1, 100.5 + i * 0.1],
    v: 10 + i,
  }));

  it('maps candles to ohlc+volume', () => {
    const { ohlc, vol } = mapCandles(candles);
    expect(ohlc).toHaveLength(40);
    expect(vol).toHaveLength(40);
    expect(ohlc[0].time).toBe(toUnix(candles[0].x));
  });

  it('builds EMA and Bollinger series', () => {
    const s = buildIndicatorSeries(candles);
    expect(s.ema9.length).toBeGreaterThan(10);
    expect(s.ema21.length).toBeGreaterThan(5);
    expect(s.bbUpper.length).toBeGreaterThan(5);
    const lastU = s.bbUpper[s.bbUpper.length - 1];
    const lastL = s.bbLower[s.bbLower.length - 1];
    expect(lastU.value).toBeGreaterThanOrEqual(lastL.value);
  });
});
