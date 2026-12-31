/**
 * QuantBoard — Confluence Engine
 * One verdict per symbol: COMPRA / VENTA / ESPERAR / SEÑALES MIXTAS.
 * Chart, Tree, Quant, Analysis, Screener and Alerts consume this — they do not
 * invent a second score.
 */

export const ACTIONS = ['COMPRA', 'VENTA', 'ESPERAR', 'SEÑALES MIXTAS'];

const ORIGIN_RANK = {
  chart: 5,
  quant: 4,
  analysis: 3,
  tree: 2,
  flow: 2,
  screener: 1,
  intel: 1,
};

export function originRank(origin) {
  return ORIGIN_RANK[origin] || 0;
}

export function sideFromAction(action) {
  if (action === 'COMPRA') return 'BUY';
  if (action === 'VENTA') return 'SELL';
  return undefined;
}

export function toneFromAction(action) {
  if (action === 'COMPRA') return 'up';
  if (action === 'VENTA') return 'down';
  if (action === 'SEÑALES MIXTAS') return 'mixed';
  return 'neutral';
}

function pushReason(reasons, line) {
  const t = String(line || '').trim();
  if (!t) return;
  if (reasons.includes(t)) return;
  reasons.push(t);
}

function invalidationCopy(action, packResults = {}, lastPrice) {
  const sr = packResults.sr;
  const zone = sr?.zones?.[0];
  const px =
    Number.isFinite(lastPrice) && lastPrice > 0
      ? lastPrice >= 10
        ? lastPrice.toFixed(2)
        : lastPrice.toFixed(4)
      : null;
  const zonePx =
    Number.isFinite(zone?.mid) && zone.mid > 0
      ? zone.mid >= 10
        ? zone.mid.toFixed(2)
        : zone.mid.toFixed(4)
      : null;

  if (action === 'COMPRA') {
    if (zone?.kind === 'support' && zonePx) {
      return `Tesis COMPRA inválida con cierre bajo soporte ${zonePx}${px ? ` (last ${px})` : ''}.`;
    }
    return `Tesis COMPRA inválida con cierre bajo el S/R de estructura o CHoCH bajista${px ? ` · last ${px}` : ''}.`;
  }
  if (action === 'VENTA') {
    if (zone?.kind === 'resistance' && zonePx) {
      return `Tesis VENTA inválida con cierre sobre resistencia ${zonePx}${px ? ` (last ${px})` : ''}.`;
    }
    return `Tesis VENTA inválida con cierre sobre el S/R de estructura o CHoCH alcista${px ? ` · last ${px}` : ''}.`;
  }
  if (action === 'SEÑALES MIXTAS') {
    return 'No hay tesis que invalidar: espera alineación (estructura + momentum + FLOW). Forzar un lado aquí es pelear contra el conflicto.';
  }
  return 'Sin tesis activa. Invalidación = abrir un lado sin confluencia.';
}

/**
 * @param {object} packResults advanced indicator pack
 * @param {object|null} classicSignal evaluateTradeSignal result
 * @param {object} extras { symbol, origin, lastPrice, flowBias, treeBias, volumeSpike }
 */
export function evaluateConfluence(packResults = {}, classicSignal = null, extras = {}) {
  const items = Object.values(packResults).filter((r) => r && !r.experimental);
  let score = 0;
  const reasons = [];
  const bull = [];
  const bear = [];

  items.forEach((r) => {
    const s = Number(r.score) || 0;
    score += s;
    if (s > 0) bull.push(r);
    if (s < 0) bear.push(r);
    if (s !== 0 && r.summary) pushReason(reasons, `${r.label}: ${r.summary}`);
  });

  const heavy = ['fibonacci', 'breakout', 'choch', 'fvg', 'sr'];
  heavy.forEach((id) => {
    const r = packResults[id];
    if (r && r.score) score += r.score * 0.5;
  });

  if (classicSignal?.action === 'COMPRA') {
    score += 0.75;
    reasons.unshift(`Classic pack: COMPRA (${classicSignal.confidence || '—'}%)`);
  } else if (classicSignal?.action === 'VENTA') {
    score -= 0.75;
    reasons.unshift(`Classic pack: VENTA (${classicSignal.confidence || '—'}%)`);
  }

  if (extras.flowBias === 'buy') {
    score += 0.4;
    pushReason(reasons, 'FLOW: agresión compradora en el tape');
  } else if (extras.flowBias === 'sell') {
    score -= 0.4;
    pushReason(reasons, 'FLOW: agresión vendedora en el tape');
  }

  const tree = Number(extras.treeBias);
  if (Number.isFinite(tree) && Math.abs(tree) >= 3) {
    if (tree > 0) {
      score += 0.25;
      pushReason(reasons, `Neural Tree: heat alcista ${tree.toFixed(1)}%`);
    } else {
      score -= 0.25;
      pushReason(reasons, `Neural Tree: heat bajista ${tree.toFixed(1)}%`);
    }
  }

  if (extras.volumeSpike) {
    pushReason(reasons, 'Volumen anómalo vs media de la sesión');
    score += score >= 0 ? 0.15 : -0.15;
  }

  const mixed = bull.length > 0 && bear.length > 0;
  let action = 'ESPERAR';
  let tone = 'neutral';
  if (!mixed && score >= 1.5) {
    action = 'COMPRA';
    tone = 'up';
  } else if (!mixed && score <= -1.5) {
    action = 'VENTA';
    tone = 'down';
  } else if (mixed) {
    action = 'SEÑALES MIXTAS';
    tone = 'mixed';
    reasons.unshift('Señales mixtas — bloques en conflicto');
  }

  const fib = packResults.fibonacci;
  const brk = packResults.breakout;
  const sr = packResults.sr;
  const choch = packResults.choch;
  const fvg = packResults.fvg;
  if (fib?.nearLevel?.golden && sr?.score && (brk?.event || choch?.event || fvg?.gaps?.length)) {
    reasons.unshift('Confluencia fuerte: Fib 61.8 + S/R + estructura/breakout/FVG');
  }

  const confidence = Math.min(92, Math.round(35 + Math.abs(score) * 12));
  const score100 = Math.max(0, Math.min(100, Math.round(50 + score * 10)));
  const symbol = extras.symbol ? String(extras.symbol).toUpperCase() : null;
  const trimmed = reasons.slice(0, 5);

  return {
    action,
    tone,
    mixed,
    confidence,
    score,
    score100,
    reasons: trimmed,
    invalidation: invalidationCopy(action, packResults, extras.lastPrice),
    bullCount: bull.length,
    bearCount: bear.length,
    symbol,
    origin: extras.origin || null,
    interval: extras.interval || null,
    updatedAt: Date.now(),
  };
}

export function emptyConfluence(symbol, origin = null) {
  return {
    action: 'ESPERAR',
    tone: 'neutral',
    mixed: false,
    confidence: 0,
    score: 0,
    score100: 50,
    reasons: ['Sin velas suficientes para un veredicto.'],
    invalidation: 'Sin tesis activa.',
    bullCount: 0,
    bearCount: 0,
    symbol: symbol ? String(symbol).toUpperCase() : null,
    origin,
    updatedAt: Date.now(),
    insufficient: true,
  };
}
