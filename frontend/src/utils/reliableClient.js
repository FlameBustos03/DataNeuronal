/**
 * QuantumNeuronalView — API Reliability Layer
 * Unified fetch with timeout, retry + backoff, circuit breaker,
 * short TTL cache + stale-while-revalidate.
 *
 * Feed status vocabulary: LIVE | DELAYED | RECONNECTING | DEGRADED | OFFLINE
 */

const DEFAULT_TIMEOUT = 10000;
const CACHE = new Map(); // key -> { data, at, status }
const CIRCUITS = new Map(); // host -> { fails, openUntil }

export const FeedStatus = {
  LIVE: 'LIVE',
  DELAYED: 'DELAYED',
  RECONNECTING: 'RECONNECTING',
  DEGRADED: 'DEGRADED',
  OFFLINE: 'OFFLINE',
  CHECKING: 'CHECKING',
  SIMULATED: 'SIMULATED',
};

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function hostOf(url) {
  try {
    return new URL(url).host;
  } catch {
    return 'unknown';
  }
}

function circuitOpen(host) {
  const c = CIRCUITS.get(host);
  if (!c) return false;
  if (Date.now() < c.openUntil) return true;
  CIRCUITS.delete(host);
  return false;
}

function recordFail(host) {
  const c = CIRCUITS.get(host) || { fails: 0, openUntil: 0 };
  c.fails += 1;
  if (c.fails >= 4) {
    c.openUntil = Date.now() + 20_000; // 20s cool-down
    c.fails = 0;
  }
  CIRCUITS.set(host, c);
}

function recordOk(host) {
  CIRCUITS.delete(host);
}

/**
 * Reliable JSON GET.
 * @param {string|string[]} urls primary + fallbacks
 * @param {{ timeout?, retries?, cacheKey?, ttlMs?, signal?, cacheTtl? }} opts
 */
export async function reliableGet(urls, opts = {}) {
  const list = Array.isArray(urls) ? urls : [urls];
  const {
    timeout = DEFAULT_TIMEOUT,
    retries = 2,
    cacheKey,
    ttlMs = 15_000,
    signal,
  } = opts;

  const key = cacheKey || list[0];
  const cached = CACHE.get(key);

  // Serve fresh cache immediately
  if (cached && Date.now() - cached.at < ttlMs) {
    return { data: cached.data, status: FeedStatus.LIVE, fromCache: true, delayed: false };
  }

  let lastErr;
  for (const url of list) {
    const host = hostOf(url);
    if (circuitOpen(host)) {
      lastErr = new Error(`Circuit open: ${host}`);
      continue;
    }

    for (let attempt = 0; attempt <= retries; attempt++) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      const ctrl = new AbortController();
      const onAbort = () => ctrl.abort();
      signal?.addEventListener('abort', onAbort);
      const timer = setTimeout(() => ctrl.abort(), timeout);
      try {
        const res = await fetch(url, { signal: ctrl.signal });
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);

        if (res.status === 429) {
          recordFail(host);
          await sleep(800 * (attempt + 1));
          lastErr = new Error('Rate limited (429)');
          continue;
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        recordOk(host);
        CACHE.set(key, { data, at: Date.now() });
        return { data, status: FeedStatus.LIVE, fromCache: false, delayed: false };
      } catch (err) {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
        if (err?.name === 'AbortError' && signal?.aborted) throw err;
        lastErr = err;
        recordFail(host);
        await sleep(300 * 2 ** attempt);
      }
    }
  }

  // Stale-while-revalidate: return last good data
  if (cached?.data != null) {
    return {
      data: cached.data,
      status: FeedStatus.DEGRADED,
      fromCache: true,
      delayed: true,
      error: lastErr,
    };
  }

  throw lastErr || new Error('All providers failed');
}

/** Clear cache entry (or all). */
export function clearReliableCache(key) {
  if (key) CACHE.delete(key);
  else CACHE.clear();
}

/** Peek circuit / cache health for boot diagnostics. */
export function getReliabilitySnapshot() {
  const circuits = [];
  CIRCUITS.forEach((v, host) => {
    circuits.push({
      host,
      open: Date.now() < v.openUntil,
      until: v.openUntil,
      fails: v.fails,
    });
  });
  return {
    cacheEntries: CACHE.size,
    circuits,
    now: Date.now(),
  };
}

/**
 * Exponential backoff helper for WebSocket reconnects.
 * attempt 0 → baseMs, then doubles up to maxMs + jitter.
 */
export function backoffMs(attempt, baseMs = 1200, maxMs = 20000) {
  const raw = Math.min(maxMs, baseMs * 2 ** Math.max(0, attempt));
  const jitter = Math.floor(Math.random() * 400);
  return raw + jitter;
}
