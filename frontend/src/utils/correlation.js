/**
 * 24h co-move matrix + sector rotation.
 * Honest: this is correlation of *today's % change*, not Pearson of returns.
 * Labeled as a proxy in the UI.
 */

import { THEMES, themeLabel, getAsset, LIVE_SYMBOLS } from './universe';

export const PERIODS = [
  { id: '1D', label: '1D', hint: 'Cambio 24h (único periodo con tape live aquí)' },
  { id: '1W', label: '1W', hint: 'Proxy 1D — no hay historia semanal en este build' },
  { id: '1M', label: '1M', hint: 'Proxy 1D — no hay historia mensual en este build' },
];

export function signedMove(stats, symbol) {
  const n = Number(stats?.[symbol]?.changePct);
  return Number.isFinite(n) ? n : null;
}

/**
 * Pairwise co-move: +1 same sign & both |move|>=0.3, -1 opposite, 0 quiet.
 * Not a statistical correlation — a desk heatmap of who moved together today.
 */
export function coMove(a, b) {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  if (Math.abs(a) < 0.15 || Math.abs(b) < 0.15) return 0;
  const same = Math.sign(a) === Math.sign(b);
  const mag = Math.min(1, (Math.abs(a) + Math.abs(b)) / 16);
  return (same ? 1 : -1) * mag;
}

export function correlationMatrix(stats, symbols = LIVE_SYMBOLS.slice(0, 10)) {
  const list = symbols.filter((s) => Number.isFinite(signedMove(stats, s)));
  const cells = list.map((row) =>
    list.map((col) => ({
      row,
      col,
      value: row === col ? 1 : coMove(signedMove(stats, row), signedMove(stats, col)),
    }))
  );
  return { symbols: list, cells, proxy: true, period: '1D' };
}

export function sectorRotation(stats) {
  return THEMES.map((t) => {
    const members = Object.keys(stats || {})
      .map((sym) => ({ sym, asset: getAsset(sym), chg: signedMove(stats, sym) }))
      .filter((m) => m.asset?.theme === t.id && Number.isFinite(m.chg));
    const avg =
      members.length > 0 ? members.reduce((a, m) => a + m.chg, 0) / members.length : null;
    const sorted = [...members].sort((a, b) => Math.abs(b.chg) - Math.abs(a.chg));
    return {
      id: t.id,
      label: themeLabel(t.id),
      avg,
      n: members.length,
      leaders: sorted.slice(0, 3).map((m) => ({ symbol: m.sym, changePct: m.chg })),
    };
  })
    .filter((s) => s.n > 0)
    .sort((a, b) => (b.avg || 0) - (a.avg || 0));
}
