/**
 * Macro panel helpers. Context only: never a COMPRA/VENTA verdict.
 */

function finiteNumber(value) {
  if (value == null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function formatRate(value, digits = 2) {
  const n = finiteNumber(value);
  if (n == null) return '—';
  return `${n.toFixed(digits)}%`;
}

export function formatSpread(value) {
  const n = finiteNumber(value);
  if (n == null) return '—';
  const sign = n > 0 ? '+' : '';
  return `${sign}${n.toFixed(2)} pp`;
}

export function curvePath(points, width = 320, height = 120, pad = 12) {
  const rates = (points || []).map((p) => Number(p.rate)).filter((n) => Number.isFinite(n));
  if (rates.length < 2) return '';
  const min = Math.min(...rates);
  const max = Math.max(...rates);
  const span = max - min || 1;
  const innerW = width - pad * 2;
  const innerH = height - pad * 2;
  return rates
    .map((rate, i) => {
      const x = pad + (i / (rates.length - 1)) * innerW;
      const y = pad + (1 - (rate - min) / span) * innerH;
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}

export function macroStatusLabel(status) {
  if (status === 'ok') return 'OPENBB';
  if (status === 'partial') return 'PARCIAL';
  if (status === 'openbb_down') return 'OPENBB OFF';
  if (status === 'empty') return 'SIN SERIE';
  return 'SIN DATO';
}
