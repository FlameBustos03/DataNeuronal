import { useEffect, useState } from 'react';
import { MarketAPI } from '../utils/api';
import { FeedStatus, reliableGet } from '../utils/reliableClient';

/**
 * Global desk feed health:
 * LIVE — backend + recent Binance ping ok
 * DELAYED — serving cached / degraded market data
 * RECONNECTING — transient
 * DEGRADED — backend down but Binance ok (or vice versa)
 * OFFLINE — both planes down
 */
export function useConnectionStatus(pollMs = 12000) {
  const [status, setStatus] = useState(FeedStatus.CHECKING);
  const [detail, setDetail] = useState({ api: 'checking', binance: 'checking' });
  const [bootReport, setBootReport] = useState(null);

  useEffect(() => {
    let cancelled = false;

    const probe = async () => {
      let apiOk = false;
      let binanceOk = false;
      let delayed = false;

      let apiMs = null;
      let binanceMs = null;
      const t0 = Date.now();
      try {
        await MarketAPI.getHealth();
        apiOk = true;
        apiMs = Date.now() - t0;
      } catch {
        apiOk = false;
      }

      const t1 = Date.now();
      try {
        const r = await reliableGet(
          [
            'https://api.binance.com/api/v3/ping',
            'https://data-api.binance.vision/api/v3/ping',
          ],
          { timeout: 5000, retries: 1, cacheKey: 'binance:ping', ttlMs: 8000 }
        );
        binanceOk = true;
        delayed = Boolean(r.delayed);
        binanceMs = Date.now() - t1;
      } catch {
        binanceOk = false;
      }

      if (cancelled) return;

      const nextDetail = {
        api: apiOk ? 'up' : 'down',
        binance: binanceOk ? (delayed ? 'delayed' : 'up') : 'down',
        apiMs,
        binanceMs,
        lastProbe: Date.now(),
      };
      setDetail(nextDetail);

      let next = FeedStatus.OFFLINE;
      if (apiOk && binanceOk && !delayed) next = FeedStatus.LIVE;
      else if (binanceOk && delayed) next = FeedStatus.DELAYED;
      else if (binanceOk && !apiOk) next = FeedStatus.DEGRADED;
      else if (apiOk && !binanceOk) next = FeedStatus.DEGRADED;
      else next = FeedStatus.OFFLINE;

      setStatus(next);
      setBootReport((prev) => prev || { ...nextDetail, at: Date.now(), status: next });
    };

    probe();
    const id = setInterval(probe, pollMs);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [pollMs]);

  return { status, detail, bootReport };
}

/** Map legacy online/offline consumers → boolean-ish helpers */
export function isFeedOnline(status) {
  return status === FeedStatus.LIVE || status === FeedStatus.DELAYED || status === FeedStatus.DEGRADED;
}
