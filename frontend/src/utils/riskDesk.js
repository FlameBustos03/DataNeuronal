/**
 * Risk desk state — account size, daily budget, max trades, soft stop.
 * Guest sessions stay in sessionStorage; accounts use localStorage.
 */

import { calcPositionSize } from './riskCalc';

export const RISK_KEY = 'qnv_risk_desk';
export const RISK_GUEST_KEY = 'qnv_risk_desk_guest';

const DEFAULTS = {
  accountSize: 10000,
  riskPct: 1,
  dailyBudgetPct: 3,
  maxTrades: 5,
};

function todayKey(now = new Date()) {
  return now.toISOString().slice(0, 10);
}

function blankDay(now = new Date()) {
  return {
    ...DEFAULTS,
    day: todayKey(now),
    tradesToday: 0,
    riskUsedUsd: 0,
    stopped: false,
  };
}

function storage(isGuest) {
  if (typeof window === 'undefined') return null;
  return isGuest ? window.sessionStorage : window.localStorage;
}

function keyFor(isGuest) {
  return isGuest ? RISK_GUEST_KEY : RISK_KEY;
}

export function loadRiskDesk(isGuest = false, now = new Date()) {
  const store = storage(isGuest);
  let parsed = blankDay(now);
  try {
    const raw = store?.getItem(keyFor(isGuest));
    if (raw) parsed = { ...parsed, ...JSON.parse(raw) };
  } catch {
    /* keep defaults */
  }
  if (parsed.day !== todayKey(now)) {
    parsed = {
      ...parsed,
      day: todayKey(now),
      tradesToday: 0,
      riskUsedUsd: 0,
      stopped: false,
    };
  }
  return parsed;
}

export function saveRiskDesk(state, isGuest = false) {
  const store = storage(isGuest);
  if (!store) return state;
  store.setItem(keyFor(isGuest), JSON.stringify(state));
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('qnv:risk-desk', { detail: state }));
  }
  return state;
}

export function riskBudget(state) {
  const eq = Number(state.accountSize) || 0;
  const budget = eq * ((Number(state.dailyBudgetPct) || 0) / 100);
  const used = Number(state.riskUsedUsd) || 0;
  const pctUsed = budget > 0 ? (used / budget) * 100 : 0;
  const trades = Number(state.tradesToday) || 0;
  const maxT = Number(state.maxTrades) || 0;
  const stopTrading =
    Boolean(state.stopped) || (budget > 0 && used >= budget) || (maxT > 0 && trades >= maxT);
  const warn = pctUsed >= 70 || (maxT > 0 && trades >= maxT - 1 && trades < maxT);
  return { budget, used, pctUsed, trades, maxT, stopTrading, warn };
}

export function recordRiskTrade(riskUsd, isGuest = false, now = new Date()) {
  const cur = loadRiskDesk(isGuest, now);
  const next = {
    ...cur,
    tradesToday: (Number(cur.tradesToday) || 0) + 1,
    riskUsedUsd: (Number(cur.riskUsedUsd) || 0) + Math.abs(Number(riskUsd) || 0),
  };
  const b = riskBudget(next);
  next.stopped = b.stopTrading;
  return saveRiskDesk(next, isGuest);
}

export function deskPosition(state, { entry, stop, target }) {
  return calcPositionSize({
    equity: state.accountSize,
    riskPct: state.riskPct,
    entry,
    stop,
    target,
  });
}

export function subscribeRiskDesk(handler) {
  if (typeof window === 'undefined') return () => {};
  const fn = (e) => handler(e.detail);
  window.addEventListener('qnv:risk-desk', fn);
  return () => window.removeEventListener('qnv:risk-desk', fn);
}
