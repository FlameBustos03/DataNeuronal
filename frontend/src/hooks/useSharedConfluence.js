import { useEffect, useMemo, useState } from 'react';
import { evaluateConfluence, emptyConfluence } from '../utils/confluence';
import { getConfluence, publishConfluence, subscribeConfluence } from '../utils/confluenceBus';

/**
 * Compute locally, publish to the desk bus, and prefer the shared verdict
 * when another module already published a higher-fidelity read for this symbol.
 */
export function useSharedConfluence({
  symbol,
  pack = {},
  classic = null,
  origin = null,
  lastPrice,
  flowBias,
  treeBias,
  volumeSpike,
  ready = true,
}) {
  const local = useMemo(() => {
    if (!ready || !symbol) return emptyConfluence(symbol, origin);
    return evaluateConfluence(pack, classic, {
      symbol,
      origin,
      lastPrice,
      flowBias,
      treeBias,
      volumeSpike,
    });
  }, [ready, symbol, pack, classic, origin, lastPrice, flowBias, treeBias, volumeSpike]);

  useEffect(() => {
    if (!ready || !symbol || local?.insufficient) return undefined;
    publishConfluence(local);
    return undefined;
  }, [ready, symbol, local]);

  const [shared, setShared] = useState(() => getConfluence(symbol));

  useEffect(() => {
    setShared(getConfluence(symbol));
    return subscribeConfluence((v) => {
      if (v?.symbol === String(symbol || '').toUpperCase()) setShared(v);
    });
  }, [symbol]);

  return shared?.symbol === String(symbol || '').toUpperCase() ? shared : local;
}
