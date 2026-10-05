/**
 * Market Organism Mode — classifies the live regime from 24h moves of the
 * crypto basket. Drives the breathing rhythm of the Neural Tree and the
 * regime chip in the status line. Pure function, no invented data.
 */

export const REGIMES = {
  standby: {
    id: 'standby',
    label: 'Standby',
    tone: 'neutral',
    color: 'var(--text-muted)',
    pulseMs: 4200,
    story: 'Esperando suficientes feeds live para leer el mercado.',
  },
  risk_on: {
    id: 'risk_on',
    label: 'Risk-on',
    tone: 'up',
    color: 'var(--buy)',
    pulseMs: 2200,
    story: 'Mayoría del basket en verde — apetito de riesgo activo.',
  },
  risk_off: {
    id: 'risk_off',
    label: 'Risk-off',
    tone: 'down',
    color: 'var(--sell)',
    pulseMs: 2200,
    story: 'Mayoría del basket en rojo — el mercado se defiende.',
  },
  high_vol: {
    id: 'high_vol',
    label: 'High vol',
    tone: 'warn',
    color: 'var(--warning)',
    pulseMs: 1200,
    story: 'Movimientos amplios en ambas direcciones — volatilidad elevada.',
  },
  compression: {
    id: 'compression',
    label: 'Compression',
    tone: 'neutral',
    color: 'var(--primary-light, #5B8CFF)',
    pulseMs: 5200,
    story: 'Rango estrecho en el basket — energía acumulándose.',
  },
  neutral: {
    id: 'neutral',
    label: 'Mixed tape',
    tone: 'neutral',
    color: 'var(--text-secondary)',
    pulseMs: 3200,
    story: 'Sin sesgo dominante — flujo mixto entre activos.',
  },
};

/**
 * @param movesInput map symbol -> {changePct} OR array of changePct numbers
 */
export function classifyRegime(movesInput) {
  const moves = Array.isArray(movesInput)
    ? movesInput.filter(Number.isFinite)
    : Object.values(movesInput || {})
        .map((t) => t?.changePct)
        .filter(Number.isFinite);

  if (moves.length < 3) {
    return { ...REGIMES.standby, avg: null, absAvg: null, breadth: null, n: moves.length };
  }

  const avg = moves.reduce((a, b) => a + b, 0) / moves.length;
  const absAvg = moves.reduce((a, b) => a + Math.abs(b), 0) / moves.length;
  const breadth = moves.filter((m) => m > 0).length / moves.length;

  let regime = REGIMES.neutral;
  if (absAvg >= 2.5) regime = REGIMES.high_vol;
  else if (absAvg < 0.45) regime = REGIMES.compression;
  else if (avg >= 0.5 && breadth >= 0.6) regime = REGIMES.risk_on;
  else if (avg <= -0.5 && breadth <= 0.4) regime = REGIMES.risk_off;

  return { ...regime, avg, absAvg, breadth, n: moves.length };
}
