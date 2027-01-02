import { useCallback, useEffect, useRef, useState } from 'react';
import { BINANCE_MAP, isLiveSymbol } from './useLiveMarket';
import { reliableGet, backoffMs, FeedStatus } from '../utils/reliableClient';

const REST = [
  'https://api.binance.com',
  'https://data-api.binance.vision',
  'https://api1.binance.com',
];
const WS = [
  'wss://stream.binance.com:9443',
  'wss://data-stream.binance.vision',
];

const MAX_COLS = 220;
const MAX_TRADES = 400;
const SAMPLE_MS = 280;

function restUrls(path) {
  return REST.map((h) => `${h}${path}`);
}

function bucket(price, step) {
  return Math.round(price / step) * step;
}

function stepFor(price) {
  if (price >= 1000) return 1;
  if (price >= 100) return 0.1;
  if (price >= 10) return 0.01;
  if (price >= 1) return 0.001;
  return 0.0001;
}

/**
 * Live L2 + tape from Binance public streams (no key).
 * Quality: LIVE L2 | TRADES ONLY | SIMULATED DEPTH | RECONNECTING | OFFLINE
 */
export function useOrderFlow(symbol) {
  const [state, setState] = useState({
    last: null,
    bid: null,
    ask: null,
    columns: [],
    trades: [],
    profile: [],
    cvd: [],
    cvdValue: 0,
    deltas: [],
    book: { bids: [], asks: [] },
    quality: FeedStatus.CHECKING,
    status: 'idle',
    error: null,
    live: false,
  });
  const [token, setToken] = useState(0);
  const retry = useCallback(() => setToken((n) => n + 1), []);

  const colsRef = useRef([]);
  const tradesRef = useRef([]);
  const profRef = useRef(new Map());
  const cvdRef = useRef(0);
  const deltasRef = useRef([]);
  const lastSample = useRef(0);
  const lastPublish = useRef(0);
  const bookRef = useRef({ bids: [], asks: [] });

  useEffect(() => {
    const live = isLiveSymbol(symbol);
    colsRef.current = [];
    tradesRef.current = [];
    profRef.current = new Map();
    cvdRef.current = 0;
    deltasRef.current = [];
    lastSample.current = 0;
    lastPublish.current = 0;
    bookRef.current = { bids: [], asks: [] };

    if (!symbol) {
      setState((s) => ({ ...s, status: 'idle', columns: [], trades: [] }));
      return undefined;
    }

    if (!live) {
      setState({
        last: null,
        bid: null,
        ask: null,
        columns: [],
        trades: [],
        profile: [],
        cvd: [],
        cvdValue: 0,
        deltas: [],
        book: { bids: [], asks: [] },
        quality: 'NO L2',
        status: 'nol2',
        error: 'Sin L2 Binance para este símbolo. El tape de profundidad sigue siendo crypto. El ticket paper sigue usable.',
        live: false,
      });
      return undefined;
    }

    const pair = BINANCE_MAP[symbol];
    let cancelled = false;
    let ws;
    let retryTimer;
    let attempt = 0;
    let hostIdx = 0;
    const abort = new AbortController();

    setState((s) => ({
      ...s,
      status: 'connecting',
      quality: FeedStatus.RECONNECTING,
      error: null,
      live: true,
      columns: [],
      trades: [],
    }));

    const pushColumn = (bids, asks) => {
      const now = Date.now();
      if (now - lastSample.current < SAMPLE_MS && colsRef.current.length) return;
      lastSample.current = now;
      const heat = [];
      bids.forEach(([p, q]) => {
        if (q > 0) heat.push({ p, q, side: 'bid' });
      });
      asks.forEach(([p, q]) => {
        if (q > 0) heat.push({ p, q, side: 'ask' });
      });
      colsRef.current = [...colsRef.current, { t: now, heat }].slice(-MAX_COLS);
    };

    const publish = (extra = {}) => {
      if (cancelled) return;
      const profile = [...profRef.current.values()]
        .sort((a, b) => b.p - a.p);
      setState((s) => ({
        ...s,
        columns: colsRef.current,
        trades: tradesRef.current,
        profile,
        cvd: deltasRef.current,
        cvdValue: cvdRef.current,
        deltas: deltasRef.current,
        book: bookRef.current,
        ...extra,
      }));
    };

    reliableGet(restUrls(`/api/v3/depth?symbol=${pair}&limit=100`), {
      signal: abort.signal,
      cacheKey: `depth:${pair}`,
      ttlMs: 2_000,
      retries: 1,
      timeout: 8000,
    })
      .then((res) => {
        if (cancelled || !res.data) return;
        const bids = (res.data.bids || []).map(([p, q]) => [Number(p), Number(q)]);
        const asks = (res.data.asks || []).map(([p, q]) => [Number(p), Number(q)]);
        bookRef.current = { bids: bids.slice(0, 16), asks: asks.slice(0, 16) };
        pushColumn(bids, asks);
        const bestBid = bids[0]?.[0];
        const bestAsk = asks[0]?.[0];
        publish({
          bid: bestBid,
          ask: bestAsk,
          last: bestBid && bestAsk ? (bestBid + bestAsk) / 2 : bestBid || bestAsk,
          quality: FeedStatus.DELAYED,
        });
      })
      .catch(() => {
        /* WS may still connect */
      });

    const connect = () => {
      if (cancelled) return;
      const host = WS[hostIdx % WS.length];
      const stream = `${pair.toLowerCase()}@depth20@100ms/${pair.toLowerCase()}@aggTrade`;
      try {
        ws = new WebSocket(`${host}/stream?streams=${stream}`);
      } catch {
        setState((s) => ({ ...s, status: 'error', quality: FeedStatus.OFFLINE, error: 'No se pudo abrir L2' }));
        return;
      }

      ws.onopen = () => {
        if (cancelled) return;
        attempt = 0;
        setState((s) => ({ ...s, status: 'live', quality: 'LIVE L2', error: null }));
      };

      ws.onmessage = (ev) => {
        if (cancelled) return;
        try {
          const msg = JSON.parse(ev.data);
          const data = msg.data || msg;
          if (data.e === 'aggTrade' || (data.a != null && data.p && data.m != null && !data.bids)) {
            const px = Number(data.p);
            const qty = Number(data.q);
            const buy = data.m === false; // taker bought
            if (!Number.isFinite(px) || !Number.isFinite(qty)) return;
            const tr = { t: data.T || Date.now(), p: px, q: qty, buy };
            tradesRef.current = [...tradesRef.current, tr].slice(-MAX_TRADES);
            const st = stepFor(px);
            const key = bucket(px, st);
            const prev = profRef.current.get(key) || { p: key, buy: 0, sell: 0 };
            if (buy) prev.buy += qty;
            else prev.sell += qty;
            profRef.current.set(key, prev);
            cvdRef.current += buy ? qty : -qty;
            const lastD = deltasRef.current[deltasRef.current.length - 1];
            if (!lastD || tr.t - lastD.t > 2500) {
              deltasRef.current = [...deltasRef.current, { t: tr.t, d: buy ? qty : -qty, cvd: cvdRef.current }].slice(-160);
            } else {
              lastD.d += buy ? qty : -qty;
              lastD.cvd = cvdRef.current;
            }
            const now = Date.now();
            if (now - lastPublish.current > 80) {
              lastPublish.current = now;
              publish({ last: px, quality: 'LIVE L2', status: 'live' });
            }
            return;
          }
          if (data.bids && data.asks) {
            const bids = data.bids.map(([p, q]) => [Number(p), Number(q)]).filter((r) => r[1] > 0);
            const asks = data.asks.map(([p, q]) => [Number(p), Number(q)]).filter((r) => r[1] > 0);
            bookRef.current = { bids: bids.slice(0, 16), asks: asks.slice(0, 16) };
            pushColumn(bids, asks);
            publish({
              bid: bids[0]?.[0] ?? null,
              ask: asks[0]?.[0] ?? null,
              quality: 'LIVE L2',
              status: 'live',
            });
          }
        } catch {
          /* ignore */
        }
      };

      ws.onclose = () => {
        if (cancelled) return;
        attempt += 1;
        if (attempt % 3 === 0) hostIdx += 1;
        setState((s) => ({
          ...s,
          status: 'reconnecting',
          quality: FeedStatus.RECONNECTING,
          error: 'Reconectando L2… el ticket sigue usable',
        }));
        retryTimer = setTimeout(connect, backoffMs(attempt));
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
          ws.onmessage = null;
          ws.onerror = null;
          ws.close();
        }
      } catch { /* noop */ }
    };
  }, [symbol, token]);

  return { ...state, retry };
}
