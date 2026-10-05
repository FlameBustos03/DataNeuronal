/**
 * AI Daily Brief — assembled from desk modules we already have.
 * Never invents headlines. Disclaimer is part of the payload.
 */

import { computeFlow, computeSentiment } from './intelModels';
import { listConfluence } from './confluenceBus';
import { filterCalendar } from './calendarFeed';

export const BRIEF_DISCLAIMER =
  'Modelo interno de QuantumNeuronalView. No es predicción garantizada ni consejo financiero.';

export function buildDailyBrief({
  stats = {},
  regime = null,
  calendar = [],
  now = new Date(),
} = {}) {
  const flow = computeFlow(stats);
  const sentiment = computeSentiment(stats);
  const movers = [
    ...(flow?.gainers || []).slice(0, 2),
    ...(flow?.losers || []).slice(0, 1),
  ]
    .filter(Boolean)
    .slice(0, 3)
    .map((r) => ({
      symbol: r.symbol,
      changePct: r.changePct,
      title: `${r.symbol} ${r.changePct >= 0 ? '+' : ''}${Number(r.changePct).toFixed(2)}%`,
    }));

  const catalysts = filterCalendar(calendar, { range: 'today', kind: 'all' }, now)
    .concat(filterCalendar(calendar, { range: 'week', kind: 'all' }, now))
    .filter((e, i, arr) => arr.findIndex((x) => x.id === e.id) === i)
    .slice(0, 2)
    .map((e) => ({
      id: e.id,
      title: e.title,
      impact: e.impact,
      kind: e.kind,
      affects: e.affects || [],
      source: e.source,
    }));

  const signals = listConfluence()
    .filter((c) => c.action === 'COMPRA' || c.action === 'VENTA')
    .slice(0, 4)
    .map((c) => ({
      symbol: c.symbol,
      action: c.action,
      score100: c.score100,
      reason: c.reasons?.[0] || '',
    }));

  const volHigh = Math.abs(Number(regime?.dispersion) || 0) > 4 || /vol|stress/i.test(regime?.label || '');
  const riskOn = (sentiment?.score || 50) >= 58 && (flow?.gainers?.[0]?.changePct || 0) > 0;
  const regimeRow = {
    label: regime?.label || (volHigh ? 'High vol' : riskOn ? 'Risk-on' : 'Risk-off / mixto'),
    story: regime?.story || 'Régimen derivado del basket 24h, no de un modelo predictivo.',
    id: volHigh ? 'highvol' : riskOn ? 'riskon' : 'riskoff',
  };

  return {
    movers,
    catalysts,
    regime: regimeRow,
    signals,
    sentiment,
    disclaimer: BRIEF_DISCLAIMER,
    at: Date.now(),
    source: 'desk',
  };
}
