import { mapCandles, buildIndicatorSeries, buildStudySeries, toUnix, chartChrome, crispChartSize } from './chartView';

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

  it('switches chart chrome between night and day', () => {
    expect(chartChrome(true).background).toBe('#131722');
    expect(chartChrome(false).background).toBe('#FFFFFF');
    expect(chartChrome(false).text).not.toBe(chartChrome(true).text);
  });

  it('snaps chart size to whole device pixels', () => {
    const box = crispChartSize(100.4, 80.2, 2);
    expect(box.width * box.devicePixelRatio).toBe(Math.round(box.width * 2));
    expect(box.height * box.devicePixelRatio).toBe(Math.round(box.height * 2));
    expect(crispChartSize(0, -4, 2).width).toBe(1);
  });

  it('builds RSI and MACD panes from the same candles', () => {
    const s = buildStudySeries(candles);
    expect(s.rsi.length).toBeGreaterThan(10);
    s.rsi.forEach((p) => {
      expect(p.value).toBeGreaterThanOrEqual(0);
      expect(p.value).toBeLessThanOrEqual(100);
    });
    expect(s.macd.length).toBeGreaterThan(5);
    expect(s.hist.length).toBeGreaterThan(0);
    expect(s.hist.every((p) => p.color)).toBe(true);
  });
});
