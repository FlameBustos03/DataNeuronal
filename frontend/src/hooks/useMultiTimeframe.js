import { useEffect, useState } from 'react';
import { BINANCE_MAP } from './useLiveMarket';
import { reliableGet } from '../utils/reliableClient';

const TFS = [
  { id: '1m', label: '1m' },
  { id: '5m', label: '5m' },
  { id: '15m', label: '15m' },
  { id: '1h', label: '1H' },
  { id: '4h', label: '4H' },
  { id: '1d', label: 'D' },
];

const HOSTS = ['https://api.binance.com', 'https://data-api.binance.vision'];
const API = process.env.REACT_APP_API_URL || 'http://localhost:5001/api';

/**
 * Align 1m→D: traders in r/Daytrading ask for this before taking a side.
 */
export function mtfAlignment(rows = []) {
  const scored = (rows || []).filter((r) => r.bias === 'bullish' || r.bias === 'bearish');
  const up = scored.filter((r) => r.bias === 'bullish').length;
  const down = scored.filter((r) => r.bias === 'bearish').length;
  if (!scored.length) return { label: 'MTF n/a', tone: 'neutral', up, down };
  if (up >= 4 && down === 0) return { label: 'ALIGNED UP', tone: 'up', up, down };
  if (down >= 4 && up === 0) return { label: 'ALIGNED DOWN', tone: 'down', up, down };
  if (up > down) return { label: `MIXED · ${up}↑ ${down}↓`, tone: 'warn', up, down };
  if (down > up) return { label: `MIXED · ${down}↓ ${up}↑`, tone: 'warn', up, down };
  return { label: 'MTF conflict', tone: 'warn', up, down };
}
export function useMultiTimeframe(symbol) {
  const [rows, setRows] = useState([]);
  const [status, setStatus] = useState('idle');

  useEffect(() => {
    const pair = BINANCE_MAP[symbol];
    let cancelled = false;
    const abort = new AbortController();
    setStatus('loading');

    Promise.all(
      TFS.map(async (tf) => {
        try {
          if (!pair) {
            const response = await fetch(
              `${API}/market/candles?symbol=${encodeURIComponent(symbol)}&interval=${tf.id}&limit=24`,
              { signal: abort.signal }
            );
            if (!response.ok) throw new Error(`Backend ${response.status}`);
            const body = await response.json();
            const rows = Array.isArray(body?.candles) ? body.candles : [];
            if (rows.length < 5) return { ...tf, bias: 'neutral', chg: null };
            const open = Number(rows[0].y?.[0]);
            const close = Number(rows[rows.length - 1].y?.[3]);
            const chg = open ? ((close - open) / open) * 100 : 0;
            const bias = chg > 0.15 ? 'bullish' : chg < -0.15 ? 'bearish' : 'neutral';
            return { ...tf, bias, chg };
          }
          const urls = HOSTS.map((h) => `${h}/api/v3/klines?symbol=${pair}&interval=${tf.id}&limit=24`);
          const { data } = await reliableGet(urls, {
            signal: abort.signal,
            cacheKey: `mtf:${pair}:${tf.id}`,
            ttlMs: 20_000,
            retries: 1,
            timeout: 8000,
          });
          if (!Array.isArray(data) || data.length < 5) return { ...tf, bias: 'neutral', chg: null };
          const open = Number(data[0][1]);
          const close = Number(data[data.length - 1][4]);
          const chg = open ? ((close - open) / open) * 100 : 0;
          const bias = chg > 0.15 ? 'bullish' : chg < -0.15 ? 'bearish' : 'neutral';
          return { ...tf, bias, chg };
        } catch {
          return { ...tf, bias: 'na', chg: null };
        }
      })
    ).then((out) => {
      if (!cancelled) {
        setRows(out);
        setStatus(pair ? 'live' : 'delayed');
      }
    });

    return () => {
      cancelled = true;
      abort.abort();
    };
  }, [symbol]);

  return { rows, status };
}
