import { useEffect, useState, useCallback } from 'react';
import axios from 'axios';

const API = process.env.REACT_APP_API_URL || 'http://localhost:5001/api';

/**
 * Tracks backend market data_source (live | mixed | delayed | empty | unknown).
 * Polls /market/live (preferred) and falls back to /health.
 */
function normalizeSource(src) {
  const value = String(src || '').toLowerCase();
  if (value === 'live' || value === 'mixed' || value === 'delayed' || value === 'empty') return value;
  if (value === 'simulated') return 'empty';
  return 'unknown';
}

export function useLiveDataStatus(pollMs = 10000) {
  const [state, setState] = useState({
    dataSource: 'unknown', // live | mixed | delayed | empty | unknown
    lastUpdate: null,
    price: null,
    symbol: null,
    loading: true,
    error: null,
  });

  const refresh = useCallback(async (signal) => {
    try {
      const { data } = await axios.get(`${API}/market/live`, {
        timeout: 25000,
        signal,
      });
      const ws = data?.websocket || {};
      const src = data?.data_source || ws.data_source || 'unknown';
      const next = {
        dataSource: normalizeSource(src),
        lastUpdate: ws.timestamp || data?.fetched_at || new Date().toISOString(),
        price: ws.price ?? null,
        symbol: 'CL=F',
        loading: false,
        error: null,
      };
      setState((prev) =>
        prev.dataSource === next.dataSource &&
        prev.lastUpdate === next.lastUpdate &&
        prev.price === next.price
          ? prev
          : next
      );
    } catch (err) {
      if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') return;
      // Fallback: health endpoint
      try {
        const { data } = await axios.get(`${API}/health`, { timeout: 6000, signal });
        setState({
          dataSource: normalizeSource(data?.market_data_source),
          lastUpdate: data?.timestamp || null,
          price: data?.market_price ?? null,
          symbol: 'CL=F',
          loading: false,
          error: null,
        });
      } catch (e2) {
        if (e2?.name === 'CanceledError' || e2?.code === 'ERR_CANCELED') return;
        setState((prev) => ({
          ...prev,
          loading: false,
          error: 'offline',
          dataSource: prev.dataSource === 'unknown' ? 'unknown' : prev.dataSource,
        }));
      }
    }
  }, []);

  useEffect(() => {
    const abort = new AbortController();
    refresh(abort.signal);
    const id = setInterval(() => refresh(abort.signal), pollMs);
    return () => {
      abort.abort();
      clearInterval(id);
    };
  }, [pollMs, refresh]);

  return state;
}

export default useLiveDataStatus;
