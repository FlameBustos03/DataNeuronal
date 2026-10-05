/**
 * Screener: 24h tape + RSI Wilder on the LIVE kline pack when available.
 * Oversold/overbought without RSI fall back to 24h % and are tagged proxy.
 */

import { getAsset, assetClassLabel } from './universe';
import { getConfluence, listConfluence } from './confluenceBus';
import { lastRsi } from './advancedIndicators';

export const SCREENER_FILTERS = [
  { id: 'all', label: 'Todos' },
  { id: 'breakout', label: 'Breakout today' },
  { id: 'oversold', label: 'Oversold (RSI ≤30)' },
  { id: 'overbought', label: 'Overbought (RSI ≥70)' },
  { id: 'volume', label: 'Volume spike' },
  { id: 'tree', label: 'Tree anomaly' },
  { id: 'compra', label: 'Quant/Confluence COMPRA' },
  { id: 'venta', label: 'Quant/Confluence VENTA' },
  { id: 'gainers', label: 'Gainers' },
  { id: 'losers', label: 'Losers' },
];

function rangePos(row) {
  const high = Number(row.high);
  const low = Number(row.low);
  const px = Number(row.price);
  if (!Number.isFinite(high) || !Number.isFinite(low) || !Number.isFinite(px) || high <= low) return null;
  return (px - low) / (high - low);
}

function median(nums) {
  const a = nums.filter(Number.isFinite).sort((x, y) => x - y);
  if (!a.length) return 0;
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

export function rowsFromStats(stats = {}) {
  const vols = Object.values(stats).map((s) => Number(s?.volumeQuote) || 0);
  const medVol = median(vols);
  return Object.entries(stats).map(([symbol, s]) => {
    const changePct = Number(s?.changePct);
    const volumeQuote = Number(s?.volumeQuote) || 0;
    const pos = rangePos({ ...s, price: s?.price });
    const conf = getConfluence(symbol);
    const asset = getAsset(symbol);
    const tags = [];
    if (Number.isFinite(pos) && pos >= 0.97 && changePct > 0) tags.push('breakout');
    if (changePct <= -5) tags.push('oversold_proxy');
    if (changePct >= 5) tags.push('overbought_proxy');
    if (medVol > 0 && volumeQuote > medVol * 1.8) tags.push('volume');
    if (Math.abs(changePct) >= 8) tags.push('tree');
    if (conf?.action === 'COMPRA') tags.push('compra');
    if (conf?.action === 'VENTA') tags.push('venta');
    if (changePct > 0) tags.push('gainers');
    if (changePct < 0) tags.push('losers');
    return {
      symbol,
      name: asset?.name || symbol,
      assetClass: asset?.assetClass || 'crypto',
      classLabel: assetClassLabel(asset?.assetClass || 'crypto'),
      changePct,
      price: Number(s?.price),
      volumeQuote,
      rangePos: pos,
      tags,
      confluence: conf
        ? { action: conf.action, score100: conf.score100, tone: conf.tone }
        : null,
    };
  });
}

/** Overlay Wilder RSI from a kline pack. Replaces 24h % proxy when RSI exists. */
export function enrichWithRsi(rows, candlesBySymbol = {}) {
  return (rows || []).map((row) => {
    const candles = candlesBySymbol[row.symbol];
    const rsi = lastRsi(candles);
    if (rsi == null) {
      const tags = [...(row.tags || [])];
      if (tags.includes('oversold_proxy')) tags.push('oversold');
      if (tags.includes('overbought_proxy')) tags.push('overbought');
      return { ...row, rsi: null, rsiLive: false, tags };
    }
    const tags = (row.tags || []).filter((t) => t !== 'oversold' && t !== 'overbought');
    if (rsi <= 30) tags.push('oversold');
    if (rsi >= 70) tags.push('overbought');
    tags.push('rsi');
    return { ...row, rsi, rsiLive: true, tags };
  });
}

export function runScreener(stats, filter = 'all', { assetClass = null, candlesBySymbol = {} } = {}) {
  let rows = enrichWithRsi(rowsFromStats(stats), candlesBySymbol).filter((r) => {
    if (assetClass && r.assetClass !== assetClass) return false;
    if (filter === 'all') return true;
    return r.tags.includes(filter);
  });
  const dir = filter === 'losers' ? 1 : -1;
  rows.sort((a, b) => dir * ((b.changePct || 0) - (a.changePct || 0)));
  if (filter === 'losers') rows.sort((a, b) => (a.changePct || 0) - (b.changePct || 0));
  if (filter === 'volume') rows.sort((a, b) => (b.volumeQuote || 0) - (a.volumeQuote || 0));
  return { rows, n: rows.length, confluenceHits: listConfluence().length };
}

export function setupTag(row) {
  if (row.tags.includes('compra')) return 'COMPRA';
  if (row.tags.includes('venta')) return 'VENTA';
  if (row.tags.includes('breakout')) return 'Breakout';
  if (row.tags.includes('volume')) return 'Vol spike';
  if (row.rsiLive && row.rsi <= 30) return `RSI ${row.rsi.toFixed(0)}`;
  if (row.rsiLive && row.rsi >= 70) return `RSI ${row.rsi.toFixed(0)}`;
  if (row.tags.includes('oversold')) return 'Oversold';
  if (row.tags.includes('overbought')) return 'Overbought';
  if (row.tags.includes('tree')) return 'Anomalía';
  return 'Scan';
}
