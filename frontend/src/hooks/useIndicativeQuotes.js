import { useEffect, useMemo, useRef, useState } from 'react';
import { isLiveSymbol } from './useLiveMarket';
import { indicativeQuote, seedPrice, stepIndicative } from '../utils/indicativeTape';

/**
 * Local ticking quotes for reference names (ETFs). Honest: never LIVE.
 */
export function useIndicativeQuotes(symbols = [], { intervalMs = 1600 } = {}) {
  const list = useMemo(() => {
    const seen = new Set();
    return (symbols || [])
      .map((s) => String(s || '').toUpperCase())
      .filter((s) => s && !isLiveSymbol(s) && !seen.has(s) && (seen.add(s) || true));
  }, [symbols]);

  const roster = list.join(',');
  const openRef = useRef({});
  const priceRef = useRef({});
  const tickRef = useRef(0);
  const [quotes, setQuotes] = useState({});

  useEffect(() => {
    if (!roster) {
      setQuotes({});
      return undefined;
    }
    const syms = roster.split(',');
    const prices = { ...priceRef.current };
    const opens = { ...openRef.current };
    const next = {};
    syms.forEach((s) => {
      if (!Number.isFinite(prices[s]) || prices[s] <= 0) prices[s] = seedPrice(s);
      if (!Number.isFinite(opens[s]) || opens[s] <= 0) opens[s] = prices[s];
      next[s] = indicativeQuote(s, prices[s], opens[s]);
    });
    priceRef.current = prices;
    openRef.current = opens;
    setQuotes(next);

    const id = setInterval(() => {
      tickRef.current += 1;
      const t = tickRef.current;
      const p = { ...priceRef.current };
      const o = openRef.current;
      const snap = {};
      roster.split(',').forEach((s) => {
        p[s] = stepIndicative(p[s] || seedPrice(s), s, t);
        snap[s] = indicativeQuote(s, p[s], o[s] || p[s]);
      });
      priceRef.current = p;
      setQuotes(snap);
    }, intervalMs);

    return () => clearInterval(id);
  }, [roster, intervalMs]);

  return quotes;
}
