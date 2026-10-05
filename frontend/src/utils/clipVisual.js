/** Visual identity for DEMO clips — unique per host / mesa, not one generic tape. */

export const HOST_KEYS = ['maya', 'macro', 'crypto', 'omar'];

export const HOST_SRC = {
  maya: '/clips/qnv-host-maya.png',
  macro: '/clips/qnv-host-macro.png',
  crypto: '/clips/qnv-host-crypto.png',
  omar: '/clips/qnv-host-omar.png',
};

function seedFrom(str) {
  let h = 2166136261;
  const s = String(str || 'qnv');
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function hostKey(clip) {
  const h = String(clip?.host || '').toLowerCase();
  if (h.includes('maya')) return 'maya';
  if (h.includes('macro')) return 'macro';
  if (h.includes('crypto') || h.includes('flash')) return 'crypto';
  if (h.includes('omar')) return 'omar';
  if (h.includes('earn')) return 'omar';
  if (clip?.kind === 'education') return 'omar';
  if (clip?.kind === 'news') return seedFrom(h) % 2 ? 'macro' : 'omar';
  return HOST_KEYS[seedFrom(`${h}|${clip?.hostEmail || ''}`) % HOST_KEYS.length];
}

export function hostPortrait(clip) {
  const key = hostKey(clip);
  return { key, src: HOST_SRC[key] };
}

export function clipStory(clip) {
  const title = String(clip?.title || '');
  if (/breakout|fail/i.test(title)) return 'fade';
  if (/cpi|yield|duration|rates/i.test(title)) return 'flush';
  if (/absorb|bid|liquidity/i.test(title)) return 'squeeze';
  if (/guidance|earn/i.test(title)) return 'fade';
  const stories = clip?.kind === 'news' ? ['flush', 'grind', 'squeeze'] : ['breakout', 'flush', 'grind', 'squeeze', 'fade'];
  return stories[seedFrom(clip?.id || title) % stories.length];
}

export function storyLabel(story, kind) {
  if (kind === 'news') {
    if (story === 'flush') return 'DURATION HIT';
    if (story === 'squeeze') return 'BID IN THE PRINT';
    return 'WAIT THE NUMBER';
  }
  if (story === 'breakout') return 'HOLD ABOVE';
  if (story === 'flush') return 'LIQUIDATION';
  if (story === 'squeeze') return 'OFFER ABSORBED';
  if (story === 'fade') return 'FAILED BREAK';
  return 'RANGE / GRIND';
}

export function symbolBase(symbol) {
  const u = String(symbol || '').toUpperCase();
  if (u.includes('BTC')) return 79420;
  if (u.includes('ETH')) return 3486;
  if (u.includes('SOL')) return 148.2;
  if (u.includes('AAPL')) return 227.8;
  if (u.includes('MSFT')) return 418.4;
  if (u.includes('NVDA')) return 131.6;
  if (u.includes('TLT')) return 91.35;
  if (u.includes('DXY')) return 104.72;
  if (u.includes('SPX')) return 5618;
  if (u.includes('NQ')) return 19840;
  if (u.includes('ES')) return 5622;
  return 80 + (seedFrom(u) % 9000) / 10;
}

export function relatedTape(symbol) {
  const u = String(symbol || '').toUpperCase();
  if (u.includes('BTC') || u.includes('ETH') || u.includes('SOL')) return ['BTCUSD', 'ETHUSD', 'SOLUSD', 'DXY'];
  if (u.includes('TLT') || u.includes('DXY') || u.includes('SPX')) return ['SPX', 'DXY', 'TLT', 'ES'];
  if (u.includes('AAPL') || u.includes('MSFT') || u.includes('NVDA')) return ['AAPL', 'MSFT', 'NVDA', 'QQQ'];
  if (u.includes('NQ') || u.includes('ES')) return ['ES', 'NQ', 'DXY', 'YM'];
  return [u || 'ES', 'NQ', 'DXY'];
}

export { seedFrom };
