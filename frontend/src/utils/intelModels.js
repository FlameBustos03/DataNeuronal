/**
 * Intel models — everything derived from the live 24h book we already fetch.
 * No invented prices. Anything that cannot be derived is flagged `sample`.
 */

import { UNIVERSE, themeLabel } from './universe';

const finite = (n) => Number.isFinite(n);

function moves(stats) {
  return Object.entries(stats || {})
    .map(([symbol, s]) => ({
      symbol,
      changePct: Number(s?.changePct),
      price: Number(s?.price),
      volumeQuote: Number(s?.volumeQuote) || 0,
      high: Number(s?.high),
      low: Number(s?.low),
    }))
    .filter((r) => finite(r.changePct));
}

/**
 * Fear/greed proxy: breadth (how many up) + drive (average move) + calm
 * (inverse dispersion). Explicitly a proxy — labeled as such in the UI.
 */
export function computeSentiment(stats) {
  const rows = moves(stats);
  if (rows.length < 3) {
    return { score: null, label: 'Sin datos', tone: 'neutral', components: [], n: rows.length };
  }
  const avg = rows.reduce((a, r) => a + r.changePct, 0) / rows.length;
  const absAvg = rows.reduce((a, r) => a + Math.abs(r.changePct), 0) / rows.length;
  const breadth = rows.filter((r) => r.changePct > 0).length / rows.length;

  const breadthScore = breadth * 100;
  const driveScore = Math.max(0, Math.min(100, 50 + avg * 10));
  const calmScore = Math.max(0, Math.min(100, 100 - absAvg * 14));
  const score = Math.round(breadthScore * 0.4 + driveScore * 0.4 + calmScore * 0.2);

  let label = 'Neutral';
  let tone = 'neutral';
  if (score >= 75) {
    label = 'Codicia';
    tone = 'up';
  } else if (score >= 58) {
    label = 'Codicia leve';
    tone = 'up';
  } else if (score <= 25) {
    label = 'Miedo';
    tone = 'down';
  } else if (score <= 42) {
    label = 'Miedo leve';
    tone = 'down';
  }

  return {
    score,
    label,
    tone,
    avg,
    absAvg,
    breadth,
    n: rows.length,
    components: [
      { id: 'breadth', label: 'Amplitud', value: Math.round(breadthScore), hint: `${Math.round(breadth * 100)}% del basket en verde` },
      { id: 'drive', label: 'Impulso', value: Math.round(driveScore), hint: `Movimiento medio ${avg >= 0 ? '+' : ''}${avg.toFixed(2)}%` },
      { id: 'calm', label: 'Calma', value: Math.round(calmScore), hint: `Dispersión media ${absAvg.toFixed(2)}%` },
    ],
  };
}

export function computeFlow(stats, { limit = 6 } = {}) {
  const rows = moves(stats);
  const byChange = [...rows].sort((a, b) => b.changePct - a.changePct);
  const volumeSorted = [...rows].sort((a, b) => b.volumeQuote - a.volumeQuote);
  const avgVol = rows.length ? rows.reduce((a, r) => a + r.volumeQuote, 0) / rows.length : 0;

  return {
    gainers: byChange.slice(0, limit),
    losers: byChange.slice(-limit).reverse(),
    volumeLeaders: volumeSorted.slice(0, limit).map((r) => ({
      ...r,
      volRatio: avgVol ? r.volumeQuote / avgVol : 1,
    })),
    spikes: volumeSorted
      .filter((r) => avgVol && r.volumeQuote > avgVol * 1.8)
      .map((r) => ({ ...r, volRatio: r.volumeQuote / avgVol })),
    avgVol,
    n: rows.length,
  };
}

/** Narrative heat = average 24h move of the live symbols inside each theme. */
export function computeNarratives(stats) {
  const rows = moves(stats);
  const bySymbol = new Map(rows.map((r) => [r.symbol, r]));
  const buckets = new Map();

  UNIVERSE.forEach((asset) => {
    const row = bySymbol.get(asset.symbol);
    if (!row) return;
    const list = buckets.get(asset.theme) || [];
    list.push({ ...row, name: asset.name });
    buckets.set(asset.theme, list);
  });

  return [...buckets.entries()]
    .map(([theme, list]) => {
      const avg = list.reduce((a, r) => a + r.changePct, 0) / list.length;
      return {
        theme,
        label: themeLabel(theme),
        avg,
        members: [...list].sort((a, b) => b.changePct - a.changePct),
        tone: avg > 0.4 ? 'up' : avg < -0.4 ? 'down' : 'neutral',
      };
    })
    .sort((a, b) => Math.abs(b.avg) - Math.abs(a.avg));
}

/**
 * Risk watch: dispersion regime, range stress (where price sits in its 24h
 * range) and outliers that break with the basket.
 */
export function computeRiskWatch(stats) {
  const rows = moves(stats);
  if (rows.length < 3) return { alerts: [], dispersion: null, n: rows.length };

  const avg = rows.reduce((a, r) => a + r.changePct, 0) / rows.length;
  const dispersion = Math.sqrt(
    rows.reduce((a, r) => a + (r.changePct - avg) ** 2, 0) / rows.length
  );

  const alerts = [];

  if (dispersion > 3) {
    alerts.push({
      id: 'dispersion-high',
      tone: 'down',
      title: 'Dispersión alta',
      detail: `Desviación ${dispersion.toFixed(2)}% entre activos — el basket dejó de moverse junto.`,
      action: 'Baja size: las correlaciones no te protegen aquí.',
    });
  } else if (dispersion < 0.6) {
    alerts.push({
      id: 'dispersion-low',
      tone: 'neutral',
      title: 'Compresión',
      detail: `Desviación ${dispersion.toFixed(2)}% — todo se mueve igual y poco.`,
      action: 'Energía acumulada: prepara escenarios de expansión.',
    });
  }

  rows.forEach((r) => {
    const opposite = Math.sign(r.changePct) !== Math.sign(avg) && Math.abs(avg) > 0.5;
    if (opposite && Math.abs(r.changePct - avg) > 3) {
      alerts.push({
        id: `break-${r.symbol}`,
        tone: r.changePct >= 0 ? 'up' : 'down',
        symbol: r.symbol,
        title: `${r.symbol} rompe correlación`,
        detail: `${r.changePct >= 0 ? '+' : ''}${r.changePct.toFixed(2)}% contra un basket en ${avg >= 0 ? '+' : ''}${avg.toFixed(2)}%.`,
        action: 'Flujo idiosincrático — revisa catalizador antes de seguirlo.',
      });
    }
    if (finite(r.high) && finite(r.low) && r.high > r.low) {
      const pos = (r.price - r.low) / (r.high - r.low);
      if (pos > 0.97) {
        alerts.push({
          id: `top-${r.symbol}`,
          tone: 'up',
          symbol: r.symbol,
          title: `${r.symbol} en el techo de su rango 24h`,
          detail: `Cotiza en el ${(pos * 100).toFixed(0)}% del rango del día.`,
          action: 'Continuación o exhaustion: espera confirmación de volumen.',
        });
      } else if (pos < 0.03) {
        alerts.push({
          id: `bot-${r.symbol}`,
          tone: 'down',
          symbol: r.symbol,
          title: `${r.symbol} en el piso de su rango 24h`,
          detail: `Cotiza en el ${(pos * 100).toFixed(0)}% del rango del día.`,
          action: 'Ruptura o rebote: no promedies a la baja sin plan.',
        });
      }
    }
  });

  return { alerts: alerts.slice(0, 8), dispersion, avg, n: rows.length };
}

export { buildCatalystCalendar, nearestCatalystFor } from './calendarFeed';

/** Signal digest — collects what the desk produced today from real modules. */
export function buildSignalDigest({ pins = [], flow = null, sentiment = null, regime = null }) {
  const items = [];

  pins.slice(0, 6).forEach((p) => {
    items.push({
      id: p.id,
      kind: 'pin',
      at: p.at,
      symbol: p.signal.symbol,
      action: p.signal.action,
      title: `${p.signal.symbol} · ${p.signal.action}`,
      detail: p.signal.reasons?.[0] || `Compartido desde ${p.signal.origin}`,
    });
  });

  if (regime?.label) {
    items.push({
      id: 'regime',
      kind: 'regime',
      at: Date.now(),
      title: `Régimen: ${regime.label}`,
      detail: regime.story || '',
    });
  }

  if (sentiment?.score != null) {
    items.push({
      id: 'sentiment',
      kind: 'sentiment',
      at: Date.now(),
      title: `Sentimiento ${sentiment.score}/100 · ${sentiment.label}`,
      detail: `Amplitud ${Math.round((sentiment.breadth || 0) * 100)}% · dispersión ${(sentiment.absAvg || 0).toFixed(2)}%`,
    });
  }

  const topGainer = flow?.gainers?.[0];
  const topLoser = flow?.losers?.[0];
  if (topGainer) {
    items.push({
      id: 'flow-up',
      kind: 'flow',
      at: Date.now(),
      symbol: topGainer.symbol,
      title: `Líder: ${topGainer.symbol} ${topGainer.changePct >= 0 ? '+' : ''}${topGainer.changePct.toFixed(2)}%`,
      detail: 'Mayor avance del basket live en 24h.',
    });
  }
  if (topLoser) {
    items.push({
      id: 'flow-down',
      kind: 'flow',
      at: Date.now(),
      symbol: topLoser.symbol,
      title: `Rezagado: ${topLoser.symbol} ${topLoser.changePct >= 0 ? '+' : ''}${topLoser.changePct.toFixed(2)}%`,
      detail: 'Mayor caída del basket live en 24h.',
    });
  }

  return items;
}
