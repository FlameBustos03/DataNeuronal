/**
 * Internal quantum scenario model — superposition, collapse, multi-path.
 * Uses live candles + confluence + regime. Never invents prices.
 */

export function computeQuantumModel({
  candles = [],
  confluence = null,
  pack = null,
  regime = null,
  liveStats = {},
  symbol = 'BTCUSD',
}) {
  const last = candles.length ? candles[candles.length - 1].y[3] : null;
  const first = candles.length ? candles[0].y[0] : null;
  const chg = last && first ? ((last - first) / first) * 100 : 0;
  const atrPct = pack?.atr?.atrPercent || 1.2;

  const trendP = Math.max(8, Math.min(62, 28 + chg * 4 + (confluence?.score || 0) * 6));
  const breakP = Math.max(8, Math.min(48, 18 + (pack?.volSpike?.spike ? 12 : 0) + Math.abs(chg) * 2));
  const rangeP = Math.max(8, Math.min(50, 40 - Math.abs(chg) * 3 + (regime?.id === 'compression' ? 18 : 0)));
  const revP = Math.max(6, Math.min(40, 14 + (confluence?.mixed ? 12 : 0)));
  const raw = [trendP, breakP, rangeP, revP];
  const sum = raw.reduce((a, b) => a + b, 0) || 1;
  const [trend, brk, range, rev] = raw.map((n) => Math.round((n / sum) * 100));

  const mixed = Boolean(confluence?.mixed);
  const strong = Math.abs(confluence?.score || 0) >= 1.5 && !mixed;
  let collapse = 'SUPERPOSICIÓN';
  let action = 'ESPERAR';
  let tone = 'neutral';
  if (strong && confluence.action === 'COMPRA') {
    collapse = 'COLAPSO · COMPRA';
    action = 'COMPRA';
    tone = 'up';
  } else if (strong && confluence.action === 'VENTA') {
    collapse = 'COLAPSO · VENTA';
    action = 'VENTA';
    tone = 'down';
  } else if (mixed || confluence?.action === 'SEÑALES MIXTAS') {
    collapse = 'SUPERPOSICIÓN · MIXTA';
    action = 'SEÑALES MIXTAS';
    tone = 'mixed';
  }

  const bullPct = Math.max(8, Math.min(78, 33 + chg * 3 + (action === 'COMPRA' ? 18 : 0)));
  const bearPct = Math.max(8, Math.min(78, 33 - chg * 3 + (action === 'VENTA' ? 18 : 0)));
  const basePct = Math.max(10, 100 - bullPct - bearPct);

  const inv = last && atrPct
    ? {
        buy: last * (1 - Math.max(0.004, atrPct / 100)),
        sell: last * (1 + Math.max(0.004, atrPct / 100)),
      }
    : { buy: null, sell: null };

  const entangled = Object.entries(liveStats || {})
    .filter(([sym]) => sym !== symbol)
    .map(([sym, s]) => ({
      symbol: sym,
      changePct: s.changePct,
      drag: last && Number.isFinite(s.changePct) ? s.changePct * 0.35 : 0,
    }))
    .sort((a, b) => Math.abs(b.changePct || 0) - Math.abs(a.changePct || 0))
    .slice(0, 5);

  return {
    last,
    collapse,
    verdict: action,
    action,
    tone,
    confidence: confluence?.confidence || 40,
    reasons: (confluence?.reasons || []).slice(0, 5),
    scenarios: [
      { id: 'trend', label: 'Tendencia', pct: trend, invalidate: 'Cierre contra EMA 9/21 y CHoCH opuesto' },
      { id: 'breakout', label: 'Breakout', pct: brk, invalidate: 'Retorno al rango = fakeout' },
      { id: 'range', label: 'Rango', pct: range, invalidate: 'Close fuera + volumen' },
      { id: 'reversal', label: 'Reversal', pct: rev, invalidate: 'Nuevo high/low de estructura' },
    ],
    paths: [
      { id: 'bull', label: 'Bull', pct: bullPct, target: last ? last * (1 + atrPct / 80) : null },
      { id: 'base', label: 'Base', pct: basePct, target: last },
      { id: 'bear', label: 'Bear', pct: bearPct, target: last ? last * (1 - atrPct / 80) : null },
    ],
    invalidation: inv,
    entangled,
    regime: regime?.label || 'Standby',
    model: 'Modelo cuántico interno · escenarios, no predicción garantizada',
    updatedAt: Date.now(),
  };
}
