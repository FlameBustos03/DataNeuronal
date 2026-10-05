import { useEffect, useMemo, useState } from 'react';
import { reliableGet, FeedStatus } from '../utils/reliableClient';
import { finnhubKey, hasFinnhub } from '../utils/providers';
import { isLiveSymbol } from './useLiveMarket';

/**
 * Optional DELAYED quotes for symbols Binance does not stream (ETFs, names).
 * Never promoted to LIVE. No-ops without REACT_APP_FINNHUB_KEY.
 */

function toTicker(q) {
  const price = Number(q?.c);
  const changePct = Number(q?.dp);
  if (!Number.isFinite(price) || price <= 0) return null;
  return {
    price,
    changePct: Number.isFinite(changePct) ? changePct : 0,
    high: Number(q?.h) || price,
    low: Number(q?.l) || price,
    open: Number(q?.o) || price,
    volumeQuote: 0,
    source: 'finnhub',
    feed: FeedStatus.DELAYED,
    ts: Number(q?.t) ? q.t * 1000 : Date.now(),
  };
}

export function useReferenceQuotes(symbols = [], { intervalMs = 40_000, limit = 16 } = {}) {
  const keyOn = hasFinnhub();
  const list = useMemo(() => {
    const seen = new Set();
    return (symbols || [])
      .map((s) => String(s || '').toUpperCase())
      .filter((s) => s && !isLiveSymbol(s) && !seen.has(s) && (seen.add(s) || true))
      .slice(0, limit);
  }, [symbols, limit]);

  const roster = list.join(',');
  const [quotes, setQuotes] = useState({});
  const [status, setStatus] = useState(keyOn ? 'idle' : 'off');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!keyOn) {
      setStatus('off');
      setQuotes({});
      return undefined;
    }
    if (!roster) {
      setStatus('idle');
      return undefined;
    }

    let cancelled = false;
    const abort = new AbortController();
    const token = finnhubKey();
    const syms = roster.split(',');

    const load = async () => {
      setStatus((prev) => (prev === 'live' || prev === 'delayed' ? prev : 'loading'));
      const next = {};
      try {
        await Promise.all(
          syms.map(async (symbol) => {
            try {
              const { data } = await reliableGet(
                `https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(symbol)}&token=${encodeURIComponent(token)}`,
                {
                  cacheKey: `finnhub:quote:${symbol}`,
                  ttlMs: 25_000,
                  retries: 1,
                  timeout: 8000,
                  signal: abort.signal,
                }
              );
              const row = toTicker(data);
              if (row) next[symbol] = row;
            } catch {
              /* one symbol failing must not blank the rest */
            }
          })
        );
        if (cancelled) return;
        setQuotes((prev) => ({ ...prev, ...next }));
        setStatus(Object.keys(next).length ? 'delayed' : 'error');
        setError(Object.keys(next).length ? '' : 'Finnhub no devolvió quotes');
      } catch (err) {
        if (cancelled || err?.name === 'AbortError') return;
        setStatus((prev) => (Object.keys(quotes).length ? 'stale' : 'error'));
        setError('Finnhub overlay offline');
      }
    };

    load();
    const id = setInterval(load, intervalMs);
    return () => {
      cancelled = true;
      abort.abort();
      clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keyOn, roster, intervalMs]);

  return { quotes, status, error, enabled: keyOn };
}
