/**
 * Economic calendar + earnings. Finnhub when a key exists; otherwise an
 * honest SAMPLE week anchored to today. Never labeled LIVE.
 */

import { finnhubKey } from './providers';
import { getAsset } from './universe';

export const IMPACT = {
  high: 'high',
  medium: 'medium',
  low: 'low',
};

const SAMPLE = [
  { dayOffset: 0, time: '08:30', kind: 'macro', title: 'CPI — inflación mensual', impact: 'high', affects: ['SPY', 'DXY', 'BTCUSD'], country: 'US' },
  { dayOffset: 0, time: '14:00', kind: 'macro', title: 'FOMC — decisión / rueda', impact: 'high', affects: ['SPY', 'TLT', 'XAUUSD'], country: 'US' },
  { dayOffset: 1, time: '07:00', kind: 'earnings', title: 'Earnings semis (pre)', impact: 'high', affects: ['NVDA', 'AMD', 'SMH'], country: 'US' },
  { dayOffset: 1, time: '10:30', kind: 'macro', title: 'Inventarios de crudo', impact: 'medium', affects: ['USO', 'XLE', 'BTCUSD'], country: 'US' },
  { dayOffset: 2, time: '08:30', kind: 'macro', title: 'NFP — nóminas no agrícolas', impact: 'high', affects: ['SPY', 'DXY', 'XAUUSD'], country: 'US' },
  { dayOffset: 2, time: '16:00', kind: 'earnings', title: 'Earnings big tech', impact: 'high', affects: ['AAPL', 'MSFT', 'GOOGL'], country: 'US' },
  { dayOffset: 3, time: '09:45', kind: 'macro', title: 'PMI manufacturero', impact: 'medium', affects: ['SPY', 'IWM'], country: 'US' },
  { dayOffset: 4, time: '08:30', kind: 'macro', title: 'GDP — avance', impact: 'high', affects: ['SPY', 'QQQ'], country: 'US' },
  { dayOffset: 5, time: '12:00', kind: 'earnings', title: 'Vencimiento / earnings crypto beta', impact: 'medium', affects: ['BTCUSD', 'ETHUSD', 'COIN'], country: 'US' },
  { dayOffset: 6, time: '10:00', kind: 'macro', title: 'Confianza del consumidor', impact: 'low', affects: ['SPY', 'XLY'], country: 'US' },
];

function atDay(base, offset, hhmm) {
  const [hh, mm] = String(hhmm || '12:00').split(':').map(Number);
  const d = new Date(base);
  d.setDate(base.getDate() + offset);
  d.setHours(hh || 0, mm || 0, 0, 0);
  return d;
}

export function buildSampleCalendar(now = new Date()) {
  const base = new Date(now);
  base.setHours(0, 0, 0, 0);
  return SAMPLE.map((c, i) => {
    const at = atDay(base, c.dayOffset, c.time);
    return {
      id: `sample-${i}`,
      ...c,
      at: at.getTime(),
      date: at,
      dateLabel: at.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }),
      source: 'sample',
    };
  });
}

/** Keep intelModels.buildCatalystCalendar working — same sample, extra fields. */
export function buildCatalystCalendar(now = new Date()) {
  return buildSampleCalendar(now);
}

export function countdownTo(at, now = Date.now()) {
  const ms = Number(at) - Number(now);
  if (!Number.isFinite(ms)) return { label: '—', overdue: false, ms: 0 };
  if (ms <= 0) return { label: 'en curso / pasado', overdue: true, ms };
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return { label: `${d}d ${h}h`, overdue: false, ms };
  if (h > 0) return { label: `${h}h ${m}m`, overdue: false, ms };
  return { label: `${m}m`, overdue: false, ms };
}

export function isSameDay(a, b) {
  const da = new Date(a);
  const db = new Date(b);
  return da.getFullYear() === db.getFullYear() && da.getMonth() === db.getMonth() && da.getDate() === db.getDate();
}

export function inNextDays(at, days, now = new Date()) {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(start.getDate() + days);
  const t = new Date(at).getTime();
  return t >= start.getTime() && t < end.getTime();
}

export function filterCalendar(events, { range = 'week', kind = 'all' } = {}, now = new Date()) {
  return (events || []).filter((e) => {
    if (kind === 'macro' && e.kind !== 'macro') return false;
    if (kind === 'earnings' && e.kind !== 'earnings') return false;
    if (range === 'today' && !isSameDay(e.at || e.date, now)) return false;
    if (range === 'week' && !inNextDays(e.at || e.date, 7, now)) return false;
    return true;
  });
}

function mapImpact(raw) {
  const s = String(raw || '').toLowerCase();
  if (s === '1' || s === 'low') return 'low';
  if (s === '3' || s === 'high') return 'high';
  return 'medium';
}

function parseFinnhubTime(row) {
  const t = row.time || row.date;
  const d = t ? new Date(t) : new Date();
  return Number.isFinite(d.getTime()) ? d : new Date();
}

export async function fetchFinnhubCalendar(now = new Date()) {
  const key = finnhubKey();
  if (!key) return { events: buildSampleCalendar(now), source: 'sample', error: null };

  const from = new Date(now);
  from.setHours(0, 0, 0, 0);
  const to = new Date(from);
  to.setDate(from.getDate() + 7);
  const iso = (d) => d.toISOString().slice(0, 10);
  const events = [];

  try {
    const eco = await fetch(
      `https://finnhub.io/api/v1/calendar/economic?from=${iso(from)}&to=${iso(to)}&token=${encodeURIComponent(key)}`
    );
    if (eco.ok) {
      const json = await eco.json();
      const rows = json.economicCalendar || json.economic || [];
      rows.slice(0, 40).forEach((row, i) => {
        const at = parseFinnhubTime(row);
        const impact = mapImpact(row.impact);
        events.push({
          id: `eco-${i}-${at.getTime()}`,
          kind: 'macro',
          title: row.event || row.name || 'Macro',
          impact,
          country: row.country || '',
          affects: ['SPY', 'QQQ', 'BTCUSD'],
          time: at.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }),
          at: at.getTime(),
          date: at,
          dateLabel: at.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }),
          source: 'finnhub',
        });
      });
    }

    const earn = await fetch(
      `https://finnhub.io/api/v1/calendar/earnings?from=${iso(from)}&to=${iso(to)}&token=${encodeURIComponent(key)}`
    );
    if (earn.ok) {
      const json = await earn.json();
      const rows = json.earningsCalendar || [];
      rows.slice(0, 30).forEach((row, i) => {
        const at = parseFinnhubTime(row);
        const sym = String(row.symbol || '').toUpperCase();
        events.push({
          id: `earn-${sym}-${i}`,
          kind: 'earnings',
          title: `Earnings ${sym}`,
          impact: 'high',
          country: 'US',
          affects: [sym].filter(Boolean),
          time: at.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }),
          at: at.getTime(),
          date: at,
          dateLabel: at.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }),
          source: 'finnhub',
        });
      });
    }

    if (!events.length) {
      return { events: buildSampleCalendar(now), source: 'sample', error: 'Finnhub vacío — SAMPLE' };
    }
    events.sort((a, b) => a.at - b.at);
    return { events, source: 'finnhub', error: null };
  } catch (err) {
    return {
      events: buildSampleCalendar(now),
      source: 'sample',
      error: err?.message || 'Finnhub no alcanzó — SAMPLE',
    };
  }
}

export function nearestCatalystFor(symbol, calendar) {
  const sym = String(symbol || '').toUpperCase();
  const asset = getAsset(sym);
  return (
    calendar.find((c) => (c.affects || []).includes(sym)) ||
    (asset ? calendar.find((c) => (c.affects || []).some((a) => getAsset(a)?.theme === asset.theme)) : null) ||
    null
  );
}
