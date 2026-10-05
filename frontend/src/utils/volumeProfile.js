/**
 * Simplified VPVR from OHLC volume. Price without volume is blind.
 */
export function calcVolumeProfile(candles, bins = 18) {
  if (!candles?.length) return { bins: [], poc: null, vah: null, val: null, spikes: [] };
  const highs = candles.map((c) => c.y[1]);
  const lows = candles.map((c) => c.y[2]);
  const lo = Math.min(...lows);
  const hi = Math.max(...highs);
  const span = hi - lo || 1;
  const acc = Array.from({ length: bins }, (_, i) => ({
    lo: lo + (span * i) / bins,
    hi: lo + (span * (i + 1)) / bins,
    vol: 0,
  }));
  candles.forEach((c) => {
    const mid = (c.y[1] + c.y[2]) / 2;
    const idx = Math.min(bins - 1, Math.max(0, Math.floor(((mid - lo) / span) * bins)));
    acc[idx].vol += c.v || 0;
  });
  const maxV = Math.max(...acc.map((b) => b.vol), 1);
  const poc = acc.reduce((a, b) => (b.vol > a.vol ? b : a), acc[0]);
  const sorted = [...acc].sort((a, b) => b.vol - a.vol);
  const vah = sorted[1] || poc;
  const val = sorted[2] || poc;

  const avg = candles.reduce((s, c) => s + (c.v || 0), 0) / candles.length;
  const spikes = candles
    .filter((c) => (c.v || 0) > avg * 2.2)
    .slice(-6)
    .map((c) => ({ t: c.x, v: c.v, ratio: avg ? c.v / avg : 0 }));

  return {
    bins: acc.map((b) => ({ ...b, pct: b.vol / maxV })),
    poc,
    vah,
    val,
    spikes,
  };
}
