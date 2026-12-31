/**
 * Shared confluence store — one verdict per symbol for the whole desk.
 * Higher-fidelity origins (Quant/Chart) are not overwritten by Tree/Screener
 * for 20s so Chart and Tree do not fight with two scores.
 */

import { originRank } from './confluence';

const EVENT = 'qnv:confluence';
const HOLD_MS = 20_000;
const bySymbol = new Map();

export function publishConfluence(verdict) {
  if (!verdict?.symbol) return verdict || null;
  const symbol = String(verdict.symbol).toUpperCase();
  const next = { ...verdict, symbol, updatedAt: verdict.updatedAt || Date.now() };
  const prev = bySymbol.get(symbol);
  if (
    prev?.origin === 'chart' &&
    next.origin !== 'chart' &&
    Date.now() - (prev.updatedAt || 0) < 120_000
  ) {
    return prev;
  }
  if (
    prev &&
    originRank(prev.origin) > originRank(next.origin) &&
    Date.now() - (prev.updatedAt || 0) < HOLD_MS
  ) {
    return prev;
  }
  bySymbol.set(symbol, next);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(EVENT, { detail: next }));
  }
  return next;
}

export function getConfluence(symbol) {
  if (!symbol) return null;
  return bySymbol.get(String(symbol).toUpperCase()) || null;
}

export function listConfluence() {
  return [...bySymbol.values()].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export function subscribeConfluence(handler) {
  if (typeof window === 'undefined') return () => {};
  const fn = (e) => handler(e.detail || null);
  window.addEventListener(EVENT, fn);
  return () => window.removeEventListener(EVENT, fn);
}

export function clearConfluence(symbol) {
  if (symbol) bySymbol.delete(String(symbol).toUpperCase());
  else bySymbol.clear();
}
