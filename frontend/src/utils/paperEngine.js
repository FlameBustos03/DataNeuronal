/**
 * QuantumNeuronalView — Paper trading engine.
 * Local, persistent, no broker. Fills against last/bid/ask quotes.
 * Never pretends to be live execution.
 */

const KEY = 'qnv_paper_v1';
const EVENT = 'qnv:paper';
const STARTING_CASH = 10_000;

let lockUntil = 0;
let book = null;

function uid() {
  return `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function emptyBook() {
  return {
    cash: STARTING_CASH,
    realized: 0,
    positions: {}, // symbol -> { side, qty, avg, sl, tp }
    working: [],
    fills: [],
    quotes: {}, // symbol -> { last, bid, ask, at }
  };
}

function read() {
  if (book) return book;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (raw && typeof raw === 'object' && Number.isFinite(raw.cash)) {
      book = {
        cash: Number(raw.cash),
        realized: Number(raw.realized) || 0,
        positions: raw.positions || {},
        working: Array.isArray(raw.working) ? raw.working : [],
        fills: Array.isArray(raw.fills) ? raw.fills : [],
        quotes: {},
      };
      return book;
    }
  } catch {
    /* corrupt store */
  }
  book = emptyBook();
  return book;
}

function write() {
  try {
    const { quotes, ...persist } = book;
    localStorage.setItem(KEY, JSON.stringify({
      ...persist,
      fills: persist.fills.slice(0, 200),
    }));
  } catch {
    /* quota */
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: snapshot() }));
}

export function snapshot() {
  const b = read();
  return {
    cash: b.cash,
    realized: b.realized,
    positions: { ...b.positions },
    working: [...b.working],
    fills: [...b.fills],
    equity: equityNow(),
  };
}

export function subscribePaper(handler) {
  const fn = (e) => handler(e.detail || snapshot());
  window.addEventListener(EVENT, fn);
  return () => window.removeEventListener(EVENT, fn);
}

export function getQuote(symbol) {
  return read().quotes[String(symbol || '').toUpperCase()] || null;
}

export function setQuote(symbol, { last, bid, ask }) {
  if (!symbol) return;
  const b = read();
  const lastN = Number(last);
  const bidN = Number.isFinite(Number(bid)) ? Number(bid) : lastN;
  const askN = Number.isFinite(Number(ask)) ? Number(ask) : lastN;
  if (!Number.isFinite(lastN)) return;
  b.quotes[String(symbol).toUpperCase()] = { last: lastN, bid: bidN, ask: askN, at: Date.now() };
  matchWorking(String(symbol).toUpperCase());
}

function markPx(symbol) {
  const q = getQuote(symbol);
  return q?.last ?? null;
}

function numOrNull(v) {
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function fillPx(side, type, quote, limitPrice) {
  if (!quote) return null;
  if (type === 'market' || type === 'stop') {
    return side === 'BUY' ? quote.ask || quote.last : quote.bid || quote.last;
  }
  return Number(limitPrice);
}

export function equityNow() {
  const b = read();
  let u = 0;
  Object.entries(b.positions).forEach(([sym, p]) => {
    const m = markPx(sym);
    if (!m || !p?.qty) return;
    u += p.side === 'BUY' ? (m - p.avg) * p.qty : (p.avg - m) * p.qty;
  });
  return b.cash + u;
}

function applyFill(symbol, side, qty, price, { reason = 'fill', sl = null, tp = null } = {}) {
  const b = read();
  const q = Number(qty);
  const px = Number(price);
  if (!Number.isFinite(q) || q <= 0 || !Number.isFinite(px) || px <= 0) return null;
  const notional = q * px;
  const pos = b.positions[symbol];

  let realizedAdd = 0;
  if (!pos || pos.qty <= 0) {
    if (side === 'BUY' && b.cash < notional) return { error: 'Saldo paper insuficiente' };
    if (side === 'BUY') b.cash -= notional;
    else b.cash += notional; // short proceeds
    b.positions[symbol] = {
      side,
      qty: q,
      avg: px,
      sl: numOrNull(sl),
      tp: numOrNull(tp),
    };
  } else if (pos.side === side) {
    if (side === 'BUY' && b.cash < notional) return { error: 'Saldo paper insuficiente' };
    if (side === 'BUY') b.cash -= notional;
    else b.cash += notional;
    const newQty = pos.qty + q;
    pos.avg = (pos.avg * pos.qty + px * q) / newQty;
    pos.qty = newQty;
    if (numOrNull(sl) != null) pos.sl = numOrNull(sl);
    if (numOrNull(tp) != null) pos.tp = numOrNull(tp);
  } else {
    const closeQty = Math.min(pos.qty, q);
    const leftover = q - closeQty;
    if (pos.side === 'SELL' && b.cash < closeQty * px) {
      return { error: 'Saldo paper insuficiente para cubrir short' };
    }
    if (leftover > 1e-12 && side === 'BUY') {
      const cashAfterClose = pos.side === 'BUY' ? b.cash + closeQty * px : b.cash - closeQty * px;
      if (cashAfterClose < leftover * px) return { error: 'Saldo paper insuficiente para flip' };
    }
    const pnl = pos.side === 'BUY' ? (px - pos.avg) * closeQty : (pos.avg - px) * closeQty;
    realizedAdd += pnl;
    b.realized += pnl;
    if (pos.side === 'BUY') b.cash += closeQty * px;
    else b.cash -= closeQty * px;
    pos.qty -= closeQty;
    if (pos.qty <= 1e-12) {
      delete b.positions[symbol];
      if (leftover > 1e-12) {
        if (side === 'BUY') b.cash -= leftover * px;
        else b.cash += leftover * px;
        b.positions[symbol] = {
          side,
          qty: leftover,
          avg: px,
          sl: numOrNull(sl),
          tp: numOrNull(tp),
        };
      }
    }
  }

  const fill = {
    id: uid(),
    symbol,
    side,
    qty: q,
    price: px,
    notional,
    reason,
    pnl: realizedAdd,
    at: Date.now(),
    paper: true,
  };
  b.fills.unshift(fill);
  return fill;
}

function shouldTrigger(order, quote) {
  const last = quote.last;
  if (order.type === 'limit') {
    return order.side === 'BUY' ? last <= order.limitPrice : last >= order.limitPrice;
  }
  if (order.type === 'stop') {
    return order.side === 'BUY' ? last >= order.stopPrice : last <= order.stopPrice;
  }
  if (order.type === 'stop_limit') {
    const hit = order.side === 'BUY' ? last >= order.stopPrice : last <= order.stopPrice;
    if (hit) {
      order.type = 'limit';
      return shouldTrigger(order, quote);
    }
  }
  return false;
}

function matchWorking(symbol) {
  const b = read();
  const quote = b.quotes[symbol];
  if (!quote) return;
  let changed = false;
  const remain = [];
  b.working.forEach((o) => {
    if (o.symbol !== symbol) {
      remain.push(o);
      return;
    }
    if (!shouldTrigger(o, quote)) {
      remain.push(o);
      return;
    }
    const px = fillPx(o.side, o.type === 'limit' ? 'limit' : 'market', quote, o.limitPrice);
    const fill = applyFill(o.symbol, o.side, o.qty, px, { reason: o.type, sl: o.sl, tp: o.tp });
    if (!fill || fill.error) {
      o.status = 'rejected';
      o.reject = fill?.error || 'Fill inválido';
      remain.push(o);
    } else {
      changed = true;
    }
  });
  b.working = remain;

  const pos = b.positions[symbol];
  if (pos && pos.qty > 0) {
    if (pos.sl != null) {
      const hit = pos.side === 'BUY' ? quote.last <= pos.sl : quote.last >= pos.sl;
      if (hit) {
        applyFill(symbol, pos.side === 'BUY' ? 'SELL' : 'BUY', pos.qty, fillPx(pos.side === 'BUY' ? 'SELL' : 'BUY', 'market', quote), { reason: 'sl' });
        changed = true;
      }
    }
    const pos2 = b.positions[symbol];
    if (pos2?.tp != null) {
      const hit = pos2.side === 'BUY' ? quote.last >= pos2.tp : quote.last <= pos2.tp;
      if (hit) {
        applyFill(symbol, pos2.side === 'BUY' ? 'SELL' : 'BUY', pos2.qty, fillPx(pos2.side === 'BUY' ? 'SELL' : 'BUY', 'market', quote), { reason: 'tp' });
        changed = true;
      }
    }
  }
  if (changed) write();
}

function locked() {
  return Date.now() < lockUntil;
}

function armLock() {
  lockUntil = Date.now() + 380;
}

export function placeOrder({
  symbol,
  side,
  type = 'market',
  qty,
  limitPrice,
  stopPrice,
  sl,
  tp,
}) {
  if (locked()) return { ok: false, error: 'Espera — evita doble envío' };
  const sym = String(symbol || '').toUpperCase();
  const sd = String(side || '').toUpperCase();
  const tp_ = String(type || 'market').toLowerCase();
  const q = Number(qty);
  if (!sym) return { ok: false, error: 'Símbolo requerido' };
  if (sd !== 'BUY' && sd !== 'SELL') return { ok: false, error: 'Side inválido' };
  if (!Number.isFinite(q) || q <= 0) return { ok: false, error: 'Size debe ser > 0' };
  if (!['market', 'limit', 'stop', 'stop_limit'].includes(tp_)) {
    return { ok: false, error: 'Tipo de orden no soportado' };
  }
  if ((tp_ === 'limit' || tp_ === 'stop_limit') && !(Number(limitPrice) > 0)) {
    return { ok: false, error: 'Precio limit inválido' };
  }
  if ((tp_ === 'stop' || tp_ === 'stop_limit') && !(Number(stopPrice) > 0)) {
    return { ok: false, error: 'Precio stop inválido' };
  }

  armLock();
  const b = read();
  const quote = b.quotes[sym];

  if (tp_ === 'market') {
    if (!quote) return { ok: false, error: 'Sin quote — espera last/bid/ask' };
    const px = fillPx(sd, 'market', quote);
    const fill = applyFill(sym, sd, q, px, { reason: 'market', sl, tp });
    if (!fill || fill.error) return { ok: false, error: fill?.error || 'Fill inválido' };
    write();
    return { ok: true, fill, status: 'filled' };
  }

  const order = {
    id: uid(),
    symbol: sym,
    side: sd,
    type: tp_,
    qty: q,
    limitPrice: Number(limitPrice) || null,
    stopPrice: Number(stopPrice) || null,
    sl: numOrNull(sl),
    tp: numOrNull(tp),
    status: 'working',
    at: Date.now(),
    paper: true,
  };
  b.working.unshift(order);
  write();
  matchWorking(sym);
  return { ok: true, order, status: read().working.some((o) => o.id === order.id) ? 'working' : 'filled' };
}

export function cancelOrder(id) {
  const b = read();
  const next = b.working.filter((o) => o.id !== id);
  if (next.length === b.working.length) return { ok: false, error: 'Orden no encontrada' };
  b.working = next;
  write();
  return { ok: true };
}

export function cancelAll(symbol) {
  const b = read();
  const sym = symbol ? String(symbol).toUpperCase() : null;
  b.working = sym ? b.working.filter((o) => o.symbol !== sym) : [];
  write();
  return { ok: true };
}

export function flatten(symbol) {
  const sym = String(symbol || '').toUpperCase();
  const b = read();
  const pos = b.positions[sym];
  if (!pos?.qty) return { ok: false, error: 'Sin posición abierta' };
  const quote = b.quotes[sym];
  if (!quote) return { ok: false, error: 'Sin quote para flatten' };
  const side = pos.side === 'BUY' ? 'SELL' : 'BUY';
  const px = fillPx(side, 'market', quote);
  const fill = applyFill(sym, side, pos.qty, px, { reason: 'flatten' });
  if (!fill || fill.error) return { ok: false, error: fill?.error || 'Fill inválido' };
  write();
  return { ok: true, fill };
}

export function resetPaper() {
  book = emptyBook();
  write();
  return snapshot();
}

export function unrealized(symbol) {
  const pos = read().positions[String(symbol || '').toUpperCase()];
  const m = markPx(symbol);
  if (!pos || !m) return 0;
  return pos.side === 'BUY' ? (m - pos.avg) * pos.qty : (pos.avg - m) * pos.qty;
}
