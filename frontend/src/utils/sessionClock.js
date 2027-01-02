/**
 * Session clock — crypto 24/7; FX windows labeled honestly.
 */
const FX = new Set(['EURUSD', 'GBPUSD', 'USDJPY']);

export function getMarketSession(symbol, candles = []) {
  const now = new Date();
  const utcH = now.getUTCHours();
  const liveCrypto = !FX.has(symbol) && symbol !== 'CL1!' && symbol !== 'DXY'
    && (String(symbol || '').endsWith('USD') || symbol === 'DYDX' || symbol === 'RENDER');
  const usCash = !liveCrypto && !FX.has(symbol) && symbol !== 'CL1!' && symbol !== 'DXY';

  let label = usCash ? 'US cash · DELAYED' : '24/7 crypto';
  let state = usCash ? 'delayed' : 'open';
  if (FX.has(symbol)) {
    // Rough FX sessions UTC
    if (utcH >= 0 && utcH < 7) {
      label = 'Asia';
      state = 'open';
    } else if (utcH >= 7 && utcH < 12) {
      label = 'London';
      state = 'open';
    } else if (utcH >= 12 && utcH < 21) {
      label = 'New York';
      state = 'open';
    } else {
      label = 'FX overlap / quiet';
      state = 'pre';
    }
  } else if (symbol === 'CL1!') {
    label = 'Oil · demo book';
    state = 'delayed';
  }

  let high = null;
  let low = null;
  if (candles.length) {
    const dayStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    const sessionBars = candles.filter((c) => c.x >= dayStart);
    const src = sessionBars.length ? sessionBars : candles.slice(-48);
    high = Math.max(...src.map((c) => c.y[1]));
    low = Math.min(...src.map((c) => c.y[2]));
  }

  return {
    liveCrypto,
    label,
    state, // open | pre | delayed
    high,
    low,
    utcH,
  };
}
