import { useEffect, useMemo, useState } from 'react';
import { reliableGet, FeedStatus } from '../utils/reliableClient';
import { finnhubKey, hasFinnhub } from '../utils/providers';
import { isLiveSymbol } from './useLiveMarket';

const API = process.env.REACT_APP_API_URL || 'http://localhost:5001/api';

/**
 * Delayed quotes for symbols Binance does not stream (ETFs, equities).
 * Prefer free Yahoo via backend /api/market/quotes; optional Finnhub overlay.
 * Never promoted to LIVE. Empty quotes stay blank until Yahoo delayed answers.
 */

function fromYahoo(q) {
  const price = Number(q?.price);
  if (!Number.isFinite(price) || price <= 0) return null;
  const changePct = Number(q?.changePct);
  return {
    price,
    changePct: Number.isFinite(changePct) ? changePct : 0,
    high: Number(q?.high) || price,
    low: Number(q?.low) || price,
    open: Number(q?.open) || price,
    volumeQuote: Number(q?.volume) || 0,
    source: 'yahoo',
    feed: FeedStatus.DELAYED,
    data_source: 'delayed',
    ts: q?.timestamp ? Date.parse(q.timestamp) || Date.now() : Date.now(),
  };
}

function fromFinnhub(q) {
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
    data_source: 'delayed',
    ts: Number(q?.t) ? q.t * 1000 : Date.now(),
  };
}

const QUOTE_CHUNK = 40;

export function chunkQuoteSymbols(symbols, size = QUOTE_CHUNK) {
  const chunks = [];
  for (let i = 0; i < symbols.length; i += size) chunks.push(symbols.slice(i, i + size));
  return chunks;
}

export function useReferenceQuotes(symbols = [], { intervalMs = 60_000, limit = 120 } = {}) {
  const list = useMemo(() => {
    const seen = new Set();
    return (symbols || [])
      .map((s) => String(s || '').toUpperCase())
      .filter((s) => s && !isLiveSymbol(s) && !seen.has(s) && (seen.add(s) || true))
      .slice(0, limit);
  }, [symbols, limit]);

  const roster = list.join(',');
  const [quotes, setQuotes] = useState({});
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!roster) {
      setStatus('idle');
      setQuotes({});
      return undefined;
    }

    let cancelled = false;
    let retryTimer;
    let emptyRetries = 0;
    const abort = new AbortController();
    const syms = roster.split(',');

    const load = async () => {
      setStatus((prev) => (prev === 'live' || prev === 'delayed' ? prev : 'loading'));
      const next = {};
      try {
        const chunks = chunkQuoteSymbols(syms, QUOTE_CHUNK);
        for (const chunk of chunks) {
          const { data } = await reliableGet(
            `${API}/market/quotes?symbols=${encodeURIComponent(chunk.join(','))}&limit=${chunk.length}`,
            {
              cacheKey: `yahoo:quotes:${chunk.join(',')}`,
              ttlMs: 45_000,
              retries: 1,
              timeout: 45000,
              signal: abort.signal,
            }
          );
          const map = data?.quotes || {};
          Object.keys(map).forEach((symbol) => {
            const row = fromYahoo(map[symbol]);
            if (row) next[symbol] = row;
          });
        }
      } catch (err) {
        if (cancelled || abort.signal.aborted) return;
        /* Yahoo path failed or timed out — try Finnhub below / keep prior */
      }

      // Optional Finnhub fill for any still-missing symbols (requires key)
      if (hasFinnhub()) {
        const missing = syms.filter((s) => !next[s]);
        const token = finnhubKey();
        await Promise.all(
          missing.slice(0, 12).map(async (symbol) => {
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
              const row = fromFinnhub(data);
              if (row) next[symbol] = row;
            } catch {
              /* ignore per-symbol */
            }
          })
        );
      }

      if (cancelled) return;
      setQuotes((prev) => ({ ...prev, ...next }));
      const n = Object.keys(next).length;
      setStatus(n ? 'delayed' : 'error');
      setError(n ? '' : 'Sin quotes Yahoo/Finnhub — last en blanco');
      if (!n && emptyRetries < 8) {
        emptyRetries += 1;
        retryTimer = setTimeout(load, 2500);
      } else if (n) {
        emptyRetries = 0;
      }
    };

    load();
    const id = setInterval(load, intervalMs);
    return () => {
      cancelled = true;
      abort.abort();
      clearInterval(id);
      clearTimeout(retryTimer);
    };
  }, [roster, intervalMs, limit]);

  return { quotes, status, error, enabled: true };
}
