import { ETF_UNIVERSE, getAsset, resolveSymbol } from './universe';

const KEY = 'qnv_watchlist';

export const FALLBACK_WATCHLIST = [
  { symbol: 'BTCUSD', name: 'Bitcoin', price: 0, change: 0, pinned: true },
  { symbol: 'ETHUSD', name: 'Ethereum', price: 0, change: 0, pinned: false },
  { symbol: 'SOLUSD', name: 'Solana', price: 0, change: 0, pinned: false },
  { symbol: 'BNBUSD', name: 'BNB', price: 0, change: 0, pinned: false },
  { symbol: 'XRPUSD', name: 'XRP', price: 0, change: 0, pinned: false },
  { symbol: 'DYDX', name: 'dYdX', price: 0, change: 0, pinned: false },
  { symbol: 'XAUUSD', name: 'Gold (PAXG)', price: 0, change: 0, pinned: false },
  { symbol: 'EURUSD', name: 'Euro / USD', price: 0, change: 0, pinned: false },
];

export function loadDeskWatchlist() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (Array.isArray(raw) && raw.length) {
      const mapped = raw.map((r) => {
        const symbol = resolveSymbol(r.symbol);
        const asset = getAsset(symbol);
        return {
          symbol,
          name: (asset && asset.name) || r.name || symbol,
          price: r.price || 0,
          change: r.change || 0,
          pinned: Boolean(r.pinned),
        };
      });
      // Dedupe after alias collapse (SPLG + SPYM → one SPYM)
      const seen = new Set();
      const deduped = [];
      mapped.forEach((row) => {
        if (seen.has(row.symbol)) return;
        seen.add(row.symbol);
        deduped.push(row);
      });
      if (JSON.stringify(deduped.map((x) => x.symbol)) !== JSON.stringify(raw.map((x) => x.symbol))) {
        try { localStorage.setItem(KEY, JSON.stringify(deduped)); } catch { /* noop */ }
      }
      return deduped;
    }
  } catch { /* noop */ }
  return FALLBACK_WATCHLIST.map((w) => ({ ...w }));
}

export function saveDeskWatchlist(items) {
  localStorage.setItem(KEY, JSON.stringify(items));
  window.dispatchEvent(new CustomEvent('qnv:watchlist', { detail: items }));
}

export function upsertWatchSymbol(item) {
  const list = loadDeskWatchlist();
  const i = list.findIndex((x) => x.symbol === item.symbol);
  if (i >= 0) {
    list[i] = { ...list[i], ...item };
  } else {
    list.unshift({ ...item, pinned: true });
  }
  saveDeskWatchlist(list);
  return list;
}

export function togglePin(symbol) {
  const list = loadDeskWatchlist().map((x) =>
    x.symbol === symbol ? { ...x, pinned: !x.pinned } : x
  );
  list.sort((a, b) => Number(b.pinned) - Number(a.pinned));
  saveDeskWatchlist(list);
  return list;
}

export function removeWatchSymbol(symbol) {
  const list = loadDeskWatchlist().filter((x) => x.symbol !== symbol);
  saveDeskWatchlist(list.length ? list : FALLBACK_WATCHLIST.map((w) => ({ ...w })));
  return loadDeskWatchlist();
}

/** Pin every ETF in the universe as a favorite. Does not drop crypto already on the list. */
export function ensureFavoriteEtfs() {
  const list = loadDeskWatchlist();
  const have = new Set(list.map((x) => x.symbol));
  let changed = false;
  ETF_UNIVERSE.forEach((e) => {
    if (!have.has(e.symbol)) {
      list.push({ symbol: e.symbol, name: e.name, price: 0, change: 0, pinned: true });
      changed = true;
    } else {
      const i = list.findIndex((x) => x.symbol === e.symbol);
      if (i >= 0 && !list[i].pinned) {
        list[i] = { ...list[i], pinned: true, name: list[i].name || e.name };
        changed = true;
      }
    }
  });
  if (changed) saveDeskWatchlist(list);
  return loadDeskWatchlist();
}
