import {
  UNIVERSE,
  ETF_BUCKETS,
  searchUniverse,
  countsByEtfBucket,
  LIVE_SYMBOLS,
  getAsset,
  resolveSymbol,
} from './universe';
import { isLiveSymbol } from '../hooks/useLiveMarket';

describe('universe ETFs', () => {
  it('ships a Finviz-sized ETF shelf', () => {
    const etfs = UNIVERSE.filter((a) => a.assetClass === 'etf');
    expect(etfs.length).toBeGreaterThanOrEqual(40);
    ETF_BUCKETS.forEach((b) => {
      expect(etfs.some((e) => e.etfBucket === b.id)).toBe(true);
    });
    expect(searchUniverse('SPY').some((a) => a.symbol === 'SPY')).toBe(true);
    expect(countsByEtfBucket().sector).toBeGreaterThan(5);
  });

  it('never marks ETFs LIVE without a Binance map', () => {
    UNIVERSE.filter((a) => a.assetClass === 'etf').forEach((e) => {
      expect(e.live).toBe(false);
      expect(isLiveSymbol(e.symbol)).toBe(false);
    });
  });

  it('maps extra FX pairs that Binance actually streams', () => {
    expect(LIVE_SYMBOLS).toEqual(expect.arrayContaining(['GBPUSD', 'AUDUSD', 'EURUSD']));
  });

  it('lists SPYM (ex-SPLG) and aliases legacy SPLG', () => {
    expect(UNIVERSE.some((a) => a.symbol === 'SPYM')).toBe(true);
    expect(UNIVERSE.some((a) => a.symbol === 'SPLG')).toBe(false);
    expect(resolveSymbol('SPLG')).toBe('SPYM');
    expect(getAsset('SPLG')?.symbol).toBe('SPYM');
    expect(getAsset('SPYM')?.name).toBe('SPDR Portfolio S&P 500');
  });
});
