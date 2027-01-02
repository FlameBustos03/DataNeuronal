/**
 * Position size from account, risk %, stop distance.
 * Advantage: no trade without a dollar risk.
 */
export function calcPositionSize({ equity, riskPct, entry, stop, target }) {
  const eq = Number(equity) || 0;
  const rp = Number(riskPct) || 0;
  const e = Number(entry) || 0;
  const s = Number(stop) || 0;
  const t = Number(target) || 0;
  const riskUsd = eq * (rp / 100);
  const hasStop = Number.isFinite(s) && s > 0 && Number.isFinite(e) && e > 0 && s !== e;
  const stopDist = hasStop ? Math.abs(e - s) : 0;
  const size = stopDist > 0 ? riskUsd / stopDist : 0;
  const rr = stopDist > 0 && t ? Math.abs(t - e) / stopDist : null;
  return {
    riskUsd,
    stopDist,
    size,
    notional: size * e,
    rr,
  };
}
