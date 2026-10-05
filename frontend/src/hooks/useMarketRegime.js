import { useMemo } from 'react';
import { useLiveTickers } from './useLiveMarket';
import { classifyRegime } from '../utils/marketRegime';

const REGIME_BASKET = ['BTCUSD', 'ETHUSD', 'SOLUSD', 'BNBUSD', 'XRPUSD', 'DOGEUSD', 'AVAXUSD', 'LINKUSD', 'SUIUSD', 'ADAUSD'];

/** Live market regime from the crypto basket (Binance miniTicker stream). */
export function useMarketRegime() {
  const { tickers, status } = useLiveTickers(REGIME_BASKET);
  const regime = useMemo(() => classifyRegime(tickers), [tickers]);
  return { regime, status };
}
