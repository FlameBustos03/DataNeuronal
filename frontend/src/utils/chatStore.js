/**
 * Chats — local-first trader desk rooms.
 *
 * There is no chat backend yet, so messages and presence live in
 * localStorage and are clearly labeled LOCAL in the UI. The store shape
 * matches what a REST/WS backend would return, so swapping the transport
 * later only means replacing load/append.
 *
 * TODO(backend): replace loadMessages/appendMessage with
 * GET /api/chats/:room and POST /api/chats/:room + socket 'chat_message'.
 */

const KEY = 'qnv_chats_v1';
const EVENT = 'qnv:chats';

export const ROOMS = [
  {
    id: 'markets',
    label: 'Markets',
    topic: 'Tape general, niveles y qué se está moviendo ahora',
    accent: '#2962FF',
  },
  {
    id: 'signals',
    label: 'Neural Signals',
    topic: 'Pins del Neural Tree: COMPRA / VENTA con su razón',
    accent: '#089981',
  },
  {
    id: 'quant',
    label: 'Quant Desk',
    topic: 'Escenarios, colapso de señal e invalidaciones',
    accent: '#9C27B0',
  },
  {
    id: 'crypto',
    label: 'Crypto',
    topic: 'BTC, ETH, alts, funding y liquidaciones',
    accent: '#F0B90B',
  },
  {
    id: 'macro',
    label: 'Macro',
    topic: 'Tasas, dólar, energía y el calendario que mueve todo',
    accent: '#FF9800',
  },
];

export const ROOM_IDS = ROOMS.map((r) => r.id);

const DESK_MEMBERS = [
  { id: 'nova', name: 'nova_desk', role: 'Momentum', online: true },
  { id: 'ale', name: 'ale.fx', role: 'Macro', online: true },
  { id: 'kat', name: 'kat_structure', role: 'Price action', online: true },
  { id: 'rho', name: 'rho_quant', role: 'Quant', online: false },
  { id: 'mig', name: 'miguel.v', role: 'Crypto', online: true },
];

function seed() {
  const now = Date.now();
  const m = (room, author, text, minsAgo, extra = {}) => ({
    id: `seed-${room}-${minsAgo}-${author}`,
    room,
    author,
    text,
    at: now - minsAgo * 60_000,
    seeded: true,
    ...extra,
  });
  return [
    m('markets', 'kat_structure', 'Tape mixto: riesgo rota a defensivos, ojo con el cierre.', 42),
    m('markets', 'ale.fx', 'DXY firme, eso pesa en todo lo que cotiza en dólares.', 26),
    m('markets', 'nova_desk', 'Volumen entrando en semis. Si rompe, rompe con volumen.', 11),
    m('signals', 'nova_desk', 'Ojo al 61.8 en ETH, si aguanta hay setup.', 33),
    m('signals', 'kat_structure', 'CHoCH bajista en SOL 15m, cancelo mi long.', 8),
    m('quant', 'rho_quant', 'Escenario rango al 41%: compresión antes de expansión.', 51),
    m('quant', 'nova_desk', 'Colapso solo con confluencia. Si hay conflicto, ESPERAR.', 19),
    m('crypto', 'miguel.v', 'Funding neutral, no veo euforia todavía.', 37),
    m('crypto', 'nova_desk', 'BTC defendiendo la zona de volumen. Mientras aguante, sesgo largo.', 6),
    m('macro', 'ale.fx', 'Semana de datos: cuidado con operar antes del print.', 74),
    m('macro', 'kat_structure', 'Oro en máximos relativos = el mercado paga por seguro.', 21),
  ];
}

function read() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (raw && Array.isArray(raw.messages)) return raw;
  } catch {
    /* corrupted store — reseed below */
  }
  return { messages: seed(), me: 'you' };
}

function write(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...state, messages: state.messages.slice(-400) }));
  } catch {
    /* quota — keep in-memory only */
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { at: Date.now() } }));
}

export function loadChats() {
  return read();
}

export function loadMessages(room) {
  return read()
    .messages.filter((m) => m.room === room)
    .sort((a, b) => a.at - b.at);
}

export function unreadHint() {
  const msgs = read().messages;
  const cutoff = Date.now() - 45 * 60_000;
  return msgs.filter((m) => m.at > cutoff && !m.seeded).length;
}

export function appendMessage({ room, text, author = 'you', signal = null }) {
  const clean = String(text || '').trim();
  if (!room || (!clean && !signal)) return null;
  const state = read();
  const msg = {
    id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    room,
    author,
    text: clean,
    at: Date.now(),
    signal,
  };
  state.messages = [...state.messages, msg];
  write(state);
  return msg;
}

/** Share a Tree/Quant verdict into a room as a structured pin. */
export function pinSignal({ room = 'signals', symbol, action, confidence, reasons = [], origin = 'Neural Tree' }) {
  if (!symbol || !action) return null;
  return appendMessage({
    room,
    author: 'you',
    text: '',
    signal: {
      symbol: String(symbol).toUpperCase(),
      action,
      confidence: Number(confidence) || null,
      reasons: reasons.slice(0, 4),
      origin,
    },
  });
}

export function pinnedSignals(limit = 12) {
  return read()
    .messages.filter((m) => m.signal)
    .sort((a, b) => b.at - a.at)
    .slice(0, limit);
}

export function subscribeChats(handler) {
  const fn = () => handler();
  window.addEventListener(EVENT, fn);
  return () => window.removeEventListener(EVENT, fn);
}

export function roomMeta(id) {
  return ROOMS.find((r) => r.id === id) || ROOMS[0];
}

/**
 * Presence is derived from the local roster, not invented per render:
 * the same room always shows the same members so the UI stays stable.
 */
export function roomPresence(roomId) {
  const idx = ROOM_IDS.indexOf(roomId);
  const members = DESK_MEMBERS.map((m, i) => ({
    ...m,
    online: m.online && (i + idx) % 4 !== 3,
  }));
  return {
    members,
    online: members.filter((m) => m.online).length,
    typing: members.find((m) => m.online && (idx + m.id.length) % 3 === 0)?.name || null,
  };
}

export function clearChats() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* noop */
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { at: Date.now() } }));
}
