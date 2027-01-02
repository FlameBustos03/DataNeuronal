import { useEffect, useRef, useState, useCallback } from 'react';
import { reliableGet, backoffMs, FeedStatus } from '../utils/reliableClient';

/**
 * Live market data via Binance public API (no key).
 * Reliability: multi-host REST, abort, exponential WS reconnect,
 * stale candle cache so a flap never blanks the chart.
 */

const BINANCE_REST_HOSTS = [
  'https://api.binance.com',
  'https://data-api.binance.vision',
  'https://api1.binance.com',
];
const BINANCE_WS_HOSTS = [
  'wss://stream.binance.com:9443',
  'wss://data-stream.binance.vision',
];
const API = process.env.REACT_APP_API_URL || 'http://localhost:5001/api';

export const BINANCE_MAP = {
  BTCUSD: 'BTCUSDT',
  ETHUSD: 'ETHUSDT',
  SOLUSD: 'SOLUSDT',
  BNBUSD: 'BNBUSDT',
  XRPUSD: 'XRPUSDT',
  DOGEUSD: 'DOGEUSDT',
  DYDX: 'DYDXUSDT',
  LINKUSD: 'LINKUSDT',
  AVAXUSD: 'AVAXUSDT',
  ADAUSD: 'ADAUSDT',
  DOTUSD: 'DOTUSDT',
  LTCUSD: 'LTCUSDT',
  BCHUSD: 'BCHUSDT',
  ATOMUSD: 'ATOMUSDT',
  NEARUSD: 'NEARUSDT',
  APTUSD: 'APTUSDT',
  ARBUSD: 'ARBUSDT',
  OPUSD: 'OPUSDT',
  SUIUSD: 'SUIUSDT',
  TONUSD: 'TONUSDT',
  TRXUSD: 'TRXUSDT',
  FILUSD: 'FILUSDT',
  AAVEUSD: 'AAVEUSDT',
  UNIUSD: 'UNIUSDT',
  INJUSD: 'INJUSDT',
  FETUSD: 'FETUSDT',
  RENDER: 'RENDERUSDT',
  SEIUSD: 'SEIUSDT',
  TIAUSD: 'TIAUSDT',
  HBARUSD: 'HBARUSDT',
  ICPUSD: 'ICPUSDT',
  XLMUSD: 'XLMUSDT',
  ETCUSD: 'ETCUSDT',
  SHIBUSD: 'SHIBUSDT',
  PEPEUSD: 'PEPEUSDT',
  WIFUSD: 'WIFUSDT',
  POLUSD: 'POLUSDT',
  XAUUSD: 'PAXGUSDT',
  EURUSD: 'EURUSDT',
  GBPUSD: 'GBPUSDT',
  AUDUSD: 'AUDUSDT',
};

export const isLiveSymbol = (symbol) => Boolean(BINANCE_MAP[symbol]);

/** Top LIVE names for RSI / structure scans — keep this small to respect rate limits. */
export const RSI_LIVE_PACK = [
  'BTCUSD',
  'ETHUSD',
  'SOLUSD',
  'BNBUSD',
  'XRPUSD',
  'DOGEUSD',
  'LINKUSD',
  'AVAXUSD',
  'ADAUSD',
  'DOTUSD',
  'LTCUSD',
  'ATOMUSD',
];

const candleCache = new Map(); // `${symbol}:${interval}` -> candles

const toCandle = (k) => ({
  x: k[0],
  y: [Number(k[1]), Number(k[2]), Number(k[3]), Number(k[4])],
  v: Number(k[5]),
});

function restUrls(path) {
  return BINANCE_REST_HOSTS.map((h) => `${h}${path}`);
}

/**
 * Live candles — status: connecting | live | reconnecting | delayed | synthetic | error
 */
export function useLiveCandles(symbol, interval = '1m', limit = 120) {
  const [candles, setCandles] = useState([]);
  const [status, setStatus] = useState('connecting');
  const [lastUpdate, setLastUpdate] = useState(null);
  const [error, setError] = useState(null);
  const [retryToken, setRetryToken] = useState(0);
  const [feedQuality, setFeedQuality] = useState(FeedStatus.CHECKING);
  const wsRef = useRef(null);
  const attemptRef = useRef(0);
  const hostIdxRef = useRef(0);

  const retry = () => setRetryToken((n) => n + 1);

  useEffect(() => {
    if (!symbol) {
      setCandles([]);
      setStatus('idle');
      setLastUpdate(null);
      setError(null);
      return undefined;
    }

    const pair = BINANCE_MAP[symbol];
    let cancelled = false;
    let retryTimer;
    let ws;
    const abort = new AbortController();
    const cacheKey = `${symbol}:${interval}`;

    setLastUpdate(null);
    setError(null);

    if (!pair) {
      const cached = candleCache.get(cacheKey);
      if (cached?.length) {
        setCandles(cached);
        setStatus('delayed');
        setFeedQuality(FeedStatus.DELAYED);
      } else {
        setCandles([]);
        setStatus('connecting');
        setFeedQuality(FeedStatus.DELAYED);
      }

      const loadDelayed = () => {
        fetch(`${API}/market/candles?symbol=${encodeURIComponent(symbol)}&interval=${encodeURIComponent(interval)}&limit=${limit}`, {
          signal: abort.signal,
        })
          .then((response) => {
            if (!response.ok) throw new Error(`Backend ${response.status}`);
            return response.json();
          })
          .then((body) => {
            if (cancelled) return;
            const rows = Array.isArray(body?.candles) ? body.candles : [];
            if (!rows.length) {
              setCandles([]);
              setStatus('error');
              setFeedQuality(FeedStatus.OFFLINE);
              setError('Yahoo no devolvió velas delayed. No se inventa un chart.');
              return;
            }
            candleCache.set(cacheKey, rows);
            setCandles(rows);
            setStatus('delayed');
            setFeedQuality(FeedStatus.DELAYED);
            setLastUpdate(Date.now());
            setError(null);
          })
          .catch((err) => {
            if (cancelled || err?.name === 'AbortError') return;
            if (!candleCache.get(cacheKey)?.length) {
              setCandles([]);
              setStatus('error');
              setFeedQuality(FeedStatus.OFFLINE);
              setError('Velas delayed no disponibles. No se inventa un chart.');
            }
          });
      };

      loadDelayed();
      const poll = setInterval(loadDelayed, 60_000);
      return () => {
        cancelled = true;
        abort.abort();
        clearInterval(poll);
      };
    }

    // Stale-while-revalidate: keep last good candles visible
    const cached = candleCache.get(cacheKey);
    if (cached?.length) {
      setCandles(cached);
      setStatus('connecting');
      setFeedQuality(FeedStatus.DELAYED);
    } else {
      setCandles([]);
      setStatus('connecting');
      setFeedQuality(FeedStatus.RECONNECTING);
    }

    let restOk = false;
    let wsOpened = false;

    reliableGet(
      restUrls(`/api/v3/klines?symbol=${pair}&interval=${interval}&limit=${limit}`),
      { signal: abort.signal, cacheKey: `klines:${cacheKey}`, ttlMs: 8_000, retries: 2, timeout: 9000 }
    )
      .then((result) => {
        if (cancelled || !Array.isArray(result.data)) return;
        restOk = true;
        const mapped = result.data.map(toCandle);
        candleCache.set(cacheKey, mapped);
        setCandles(mapped);
        setFeedQuality(result.delayed ? FeedStatus.DELAYED : FeedStatus.LIVE);
        if (!wsOpened) setStatus(result.delayed ? 'delayed' : 'connecting');
      })
      .catch((err) => {
        if (cancelled || err?.name === 'AbortError') return;
        if (!wsOpened && !cached?.length) {
          setError('Historial no disponible — esperando stream…');
        }
      });

    const connect = () => {
      if (cancelled) return;
      const wsHost = BINANCE_WS_HOSTS[hostIdxRef.current % BINANCE_WS_HOSTS.length];
      try {
        ws = new WebSocket(`${wsHost}/ws/${pair.toLowerCase()}@kline_${interval}`);
        wsRef.current = ws;
      } catch {
        setStatus('error');
        setFeedQuality(FeedStatus.OFFLINE);
        setError('No se pudo abrir WebSocket');
        return;
      }

      ws.onopen = () => {
        if (cancelled) return;
        wsOpened = true;
        attemptRef.current = 0;
        setStatus('live');
        setFeedQuality(FeedStatus.LIVE);
        setError(null);
      };

      ws.onmessage = (ev) => {
        if (cancelled) return;
        try {
          const { k } = JSON.parse(ev.data);
          if (!k) return;
          const candle = {
            x: k.t,
            y: [Number(k.o), Number(k.h), Number(k.l), Number(k.c)],
            v: Number(k.v),
          };
          setLastUpdate(Date.now());
          setCandles((prev) => {
            let next;
            if (prev.length && prev[prev.length - 1].x === candle.x) {
              next = [...prev.slice(0, -1), candle];
            } else {
              // keep lazy-loaded history; only cap at a sane ceiling
              next = [...prev, candle].slice(-Math.max(limit, 2500));
            }
            candleCache.set(cacheKey, next);
            return next;
          });
          setStatus('live');
          setFeedQuality(FeedStatus.LIVE);
        } catch {
          /* ignore malformed */
        }
      };

      ws.onclose = () => {
        if (cancelled) return;
        wsOpened = false;
        attemptRef.current += 1;
        if (attemptRef.current % 3 === 0) hostIdxRef.current += 1;
        setStatus('reconnecting');
        setFeedQuality(FeedStatus.RECONNECTING);
        setError(restOk || candleCache.get(cacheKey)?.length ? 'Reconectando mercado…' : 'Stream caído');
        retryTimer = setTimeout(connect, backoffMs(attemptRef.current));
      };

      ws.onerror = () => {
        try { ws.close(); } catch { /* noop */ }
      };
    };

    connect();

    return () => {
      cancelled = true;
      abort.abort();
      clearTimeout(retryTimer);
      try {
        if (ws) {
          ws.onclose = null;
          ws.onerror = null;
          ws.onmessage = null;
          ws.close();
        }
      } catch { /* noop */ }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol, interval, limit, retryToken]);

  const candlesRef = useRef(candles);
  candlesRef.current = candles;
  const olderLock = useRef(false);

  const loadOlder = useCallback(async () => {
    const pair = BINANCE_MAP[symbol];
    const first = candlesRef.current[0];
    if (!symbol || !first || olderLock.current) return false;
    if (!pair) return false;
    olderLock.current = true;
    try {
      const { data } = await reliableGet(
        restUrls(`/api/v3/klines?symbol=${pair}&interval=${interval}&endTime=${first.x - 1}&limit=400`),
        { cacheKey: `klines-old:${symbol}:${interval}:${first.x}`, ttlMs: 45_000, retries: 1, timeout: 9000 }
      );
      if (!Array.isArray(data) || !data.length) return false;
      const mapped = data.map(toCandle).filter((c) => c.x < first.x);
      if (!mapped.length) return false;
      setCandles((prev) => {
        const seen = new Set();
        const out = [];
        [...mapped, ...prev].forEach((c) => {
          if (seen.has(c.x)) return;
          seen.add(c.x);
          out.push(c);
        });
        out.sort((a, b) => a.x - b.x);
        const trimmed = out.slice(-2500);
        candleCache.set(`${symbol}:${interval}`, trimmed);
        return trimmed;
      });
      return true;
    } catch {
      return false;
    } finally {
      olderLock.current = false;
    }
  }, [symbol, interval]);

  return { candles, status, lastUpdate, error, retry, feedQuality, loadOlder };
}

export function useLiveTickers(symbols) {
  const [tickers, setTickers] = useState({});
  const [status, setStatus] = useState('connecting');
  const [error, setError] = useState(null);
  const [retryToken, setRetryToken] = useState(0);
  const attemptRef = useRef(0);
  const hostIdxRef = useRef(0);
  const key = (symbols || []).filter(isLiveSymbol).join(',');

  const retry = () => setRetryToken((n) => n + 1);

  useEffect(() => {
    const live = key ? key.split(',') : [];
    if (!live.length) {
      setStatus('idle');
      return undefined;
    }

    const pairToUi = {};
    live.forEach((s) => {
      pairToUi[BINANCE_MAP[s]] = s;
    });
    const streams = live.map((s) => `${BINANCE_MAP[s].toLowerCase()}@miniTicker`).join('/');

    let cancelled = false;
    let ws;
    let retryTimer;

    setStatus('connecting');
    setError(null);

    const connect = () => {
      if (cancelled) return;
      const wsHost = BINANCE_WS_HOSTS[hostIdxRef.current % BINANCE_WS_HOSTS.length];
      try {
        ws = new WebSocket(`${wsHost}/stream?streams=${streams}`);
      } catch {
        if (!cancelled) {
          setStatus('error');
          setError('Watchlist WS no disponible');
        }
        return;
      }

      ws.onopen = () => {
        if (cancelled) return;
        attemptRef.current = 0;
        setStatus('live');
        setError(null);
      };

      ws.onmessage = (ev) => {
        if (cancelled) return;
        try {
          const { data } = JSON.parse(ev.data);
          if (!data?.s) return;
          const ui = pairToUi[data.s];
          if (!ui) return;
          const close = Number(data.c);
          const open = Number(data.o);
          setTickers((prev) => ({
            ...prev,
            [ui]: { price: close, changePct: open ? ((close - open) / open) * 100 : 0 },
          }));
        } catch { /* noop */ }
      };

      ws.onclose = () => {
        if (cancelled) return;
        attemptRef.current += 1;
        if (attemptRef.current % 3 === 0) hostIdxRef.current += 1;
        setStatus('reconnecting');
        setError('Reconectando watchlist…');
        retryTimer = setTimeout(connect, backoffMs(attemptRef.current));
      };

      ws.onerror = () => {
        try { ws.close(); } catch { /* noop */ }
      };
    };

    connect();

    return () => {
      cancelled = true;
      clearTimeout(retryTimer);
      try {
        if (ws) {
          ws.onclose = null;
          ws.onerror = null;
          ws.onmessage = null;
          ws.close();
        }
      } catch { /* noop */ }
    };
  }, [key, retryToken]);

  // miniTicker only prints when a pair trades. Seed quiet LIVE names from the
  // 24h REST snapshot so the watchlist does not stay blank.
  useEffect(() => {
    const live = key ? key.split(',') : [];
    if (!live.length) return undefined;
    let cancelled = false;
    const abort = new AbortController();
    fetch24hStats(live, { signal: abort.signal })
      .then((rows) => {
        if (cancelled) return;
        setTickers((prev) => {
          const next = { ...prev };
          Object.keys(rows).forEach((symbol) => {
            if (!next[symbol]?.price) next[symbol] = rows[symbol];
          });
          return next;
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      abort.abort();
    };
  }, [key, retryToken]);

  return { tickers, status, error, retry };
}

/** One-shot 24h stats with multi-host + cache. Chunks so one bad pair cannot blank the book. */
export async function fetch24hStats(uiSymbols, { signal } = {}) {
  const live = (uiSymbols || []).filter(isLiveSymbol);
  if (!live.length) return {};
  const out = {};
  for (let i = 0; i < live.length; i += 18) {
    const chunk = live.slice(i, i + 18);
    const pairs = chunk.map((s) => `"${BINANCE_MAP[s]}"`).join(',');
    const path = `/api/v3/ticker/24hr?symbols=[${pairs}]`;
    try {
      const { data: rows } = await reliableGet(restUrls(path), {
        signal,
        cacheKey: `24h:${chunk.join(',')}`,
        ttlMs: 12_000,
        retries: 2,
      });
      if (!Array.isArray(rows)) continue;
      const byPair = {};
      rows.forEach((r) => {
        byPair[r.symbol] = r;
      });
      chunk.forEach((s) => {
        const r = byPair[BINANCE_MAP[s]];
        if (r) {
          out[s] = {
            price: Number(r.lastPrice),
            changePct: Number(r.priceChangePercent),
            volumeQuote: Number(r.quoteVolume),
            high: Number(r.highPrice),
            low: Number(r.lowPrice),
          };
        }
      });
    } catch (err) {
      if (err?.name === 'AbortError') throw err;
    }
  }
  return out;
}

/**
 * REST klines for a small LIVE pack (screener RSI, honest alerts).
 * Never invents series: missing pairs are omitted.
 */
export async function fetchKlinePack(uiSymbols, { interval = '1h', limit = 80, signal } = {}) {
  const live = (uiSymbols || []).filter(isLiveSymbol);
  const out = {};
  await Promise.all(
    live.map(async (symbol) => {
      const pair = BINANCE_MAP[symbol];
      if (!pair) return;
      try {
        const { data } = await reliableGet(
          restUrls(`/api/v3/klines?symbol=${pair}&interval=${interval}&limit=${limit}`),
          {
            signal,
            cacheKey: `klines-pack:${symbol}:${interval}:${limit}`,
            ttlMs: 45_000,
            retries: 1,
            timeout: 9000,
          }
        );
        if (Array.isArray(data) && data.length) out[symbol] = data.map(toCandle);
      } catch (err) {
        if (err?.name === 'AbortError') throw err;
      }
    })
  );
  return out;
}
