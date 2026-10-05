/**
 * QuantumNeuronalView — Market Broadcast (DEMO LIVE).
 * No media provider is wired. Local catalog + chat. Never pretend this is a real CDN.
 *
 * TODO(provider): LiveKit / Cloudflare Stream / Mux / IVS
 *   REACT_APP_LIVEKIT_URL=
 *   REACT_APP_STREAM_MODE=demo | livekit
 */

const KEY = 'qnv_stream_v1';
const PENDING_KEY = 'qnv_stream_pending';
const EVENT = 'qnv:stream';
const MAX_CHAT = 80;
const MAX_CLIPS = 80;
const CLIP_TIMERS = new Map();

export const STREAM_MODE = (process.env.REACT_APP_STREAM_MODE || 'demo').toLowerCase();
export const IS_DEMO_STREAM = STREAM_MODE !== 'livekit' && STREAM_MODE !== 'mux';

/** Hard cap. UI + store reject anything above this. */
export const CLIP_MAX_SEC = 30;
export const CLIP_PRESETS = [5, 15, 30];
export const CLIP_OVER_LIMIT_MSG = 'Máximo 30 segundos';

/** Desk-rendered highlight. Never a stock-footage URL. */
export const DEMO_CLIP_SRC = 'qnv-desk';

export const KINDS = [
  { id: 'trader', label: 'Trader', badge: 'TRADER' },
  { id: 'news', label: 'News Desk', badge: 'NEWS' },
  { id: 'education', label: 'Education', badge: 'EDU' },
];

export const CATEGORIES = [
  { id: 'markets', label: 'Markets' },
  { id: 'macro', label: 'Macro' },
  { id: 'crypto', label: 'Crypto' },
  { id: 'earnings', label: 'Earnings' },
  { id: 'fed', label: 'Fed / Rates' },
  { id: 'technicals', label: 'Technicals' },
];

function uid(prefix = 'st') {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function seedCatalog() {
  const now = Date.now();
  return [
    {
      id: 'desk-macro',
      title: 'CPI Watch — duration & DXY',
      host: 'QNV Macro Wire',
      hostEmail: 'desk-macro@qnv.local',
      kind: 'news',
      category: 'macro',
      status: 'live',
      demo: true,
      viewers: 1840,
      likes: 312,
      tags: ['Macro', 'CPI', 'Rates'],
      symbols: ['SPX', 'DXY', 'TLT'],
      headline: 'Front-end yields bid into the print',
      impact: 'Si el core sorprende al alza, duration sufre y el equity espera. No es consejo.',
      urgency: 'BREAKING',
      description: 'Mesa macro propia de QuantumNeuronalView. Contexto de rates en vivo.',
      privacy: 'public',
      startedAt: now - 18 * 60000,
      signal: 'NEUTRAL',
    },
    {
      id: 'desk-crypto',
      title: 'Crypto Flash — BTC liquidity',
      host: 'QNV Crypto Flash',
      hostEmail: 'desk-crypto@qnv.local',
      kind: 'news',
      category: 'crypto',
      status: 'live',
      demo: true,
      viewers: 962,
      likes: 140,
      tags: ['Crypto', 'BTC', 'Flow'],
      symbols: ['BTCUSD', 'ETHUSD'],
      headline: 'Spot bid absorbs the offer into 80k',
      impact: 'Agresión de compra en tape; vigilar si el wall de asks se recarga.',
      urgency: 'SCHEDULED',
      description: 'Flash desk crypto. Tape + headlines, marca QNV.',
      privacy: 'public',
      startedAt: now - 42 * 60000,
      signal: 'COMPRA',
    },
    {
      id: 'desk-earn',
      title: 'Earnings Open — mega-cap tape',
      host: 'QNV Earnings Open',
      hostEmail: 'desk-earn@qnv.local',
      kind: 'news',
      category: 'earnings',
      status: 'live',
      demo: true,
      viewers: 540,
      likes: 88,
      tags: ['Earnings', 'Equities'],
      symbols: ['AAPL', 'MSFT', 'NVDA'],
      headline: 'Guidance > print: the tape cares about the call',
      impact: 'Reacción típica: gap y fade si el guide no acompaña.',
      urgency: 'EARNINGS',
      description: 'Apertura de resultados. Simulador de mesa, no partner de media.',
      privacy: 'public',
      startedAt: now - 8 * 60000,
      signal: 'NEUTRAL',
    },
    {
      id: 'trader-btc',
      title: 'Tape reading · BTC session',
      host: 'Desk Trader Maya',
      hostEmail: 'maya@qnv.local',
      kind: 'trader',
      category: 'technicals',
      status: 'live',
      demo: true,
      viewers: 218,
      likes: 41,
      tags: ['Technicals', 'BTC', 'Scalp'],
      symbols: ['BTCUSD'],
      headline: 'Esperando absorción en el bid',
      impact: 'Setup de continuación solo si el delta se sostiene.',
      urgency: '',
      description: 'Sesión de order flow. DEMO LIVE — no hay CDN.',
      privacy: 'public',
      startedAt: now - 25 * 60000,
      signal: 'ESPERAR',
    },
    {
      id: 'up-fed',
      title: 'FOMC preview — levels & language',
      host: 'QNV Macro Wire',
      hostEmail: 'desk-macro@qnv.local',
      kind: 'news',
      category: 'fed',
      status: 'upcoming',
      demo: true,
      viewers: 0,
      likes: 0,
      tags: ['Fed', 'Macro'],
      symbols: ['ES', 'DXY'],
      headline: '',
      impact: '',
      urgency: 'RATES',
      description: 'Programado. Brief de niveles y lenguaje de la Fed.',
      privacy: 'public',
      startsAt: now + 3 * 3600000,
    },
    {
      id: 'vod-1',
      title: 'Session recap — failed breakout',
      host: 'Desk Trader Omar',
      hostEmail: 'omar@qnv.local',
      kind: 'education',
      category: 'technicals',
      status: 'replay',
      demo: true,
      viewers: 0,
      likes: 19,
      tags: ['Education', 'Breakout'],
      symbols: ['NQ'],
      headline: '',
      impact: '',
      description: 'Replay de una sesión. Sin video real — ficha de archivo.',
      privacy: 'public',
      startedAt: now - 86400000,
    },
  ];
}

function seedClips() {
  const now = Date.now();
  return [
    {
      id: 'clip-macro-1',
      streamId: 'desk-macro',
      title: 'Yields bid into the print',
      tags: ['Macro', 'CPI'],
      symbol: 'TLT',
      durationSec: 15,
      source: 'auto',
      status: 'ready',
      demo: true,
      src: DEMO_CLIP_SRC,
      createdAt: now - 12 * 60000,
      host: 'QNV Macro Wire',
      kind: 'news',
      streamTitle: 'CPI Watch — duration & DXY',
    },
    {
      id: 'clip-crypto-1',
      streamId: 'desk-crypto',
      title: 'Spot absorbs the offer',
      tags: ['Crypto', 'BTC'],
      symbol: 'BTCUSD',
      durationSec: 30,
      source: 'last',
      status: 'ready',
      demo: true,
      src: DEMO_CLIP_SRC,
      createdAt: now - 28 * 60000,
      host: 'QNV Crypto Flash',
      kind: 'news',
      streamTitle: 'Crypto Flash — BTC liquidity',
    },
    {
      id: 'clip-btc-1',
      streamId: 'trader-btc',
      title: 'Bid holding — 5s highlight',
      tags: ['Technicals'],
      symbol: 'BTCUSD',
      durationSec: 5,
      source: 'moment',
      status: 'ready',
      demo: true,
      src: DEMO_CLIP_SRC,
      createdAt: now - 20 * 60000,
      host: 'Desk Trader Maya',
      kind: 'trader',
      streamTitle: 'Tape reading · BTC session',
    },
    {
      id: 'clip-vod-1',
      streamId: 'vod-1',
      title: 'Failed breakout recap',
      tags: ['Education', 'Breakout'],
      symbol: 'NQ',
      durationSec: 15,
      source: 'auto',
      status: 'ready',
      demo: true,
      src: DEMO_CLIP_SRC,
      createdAt: now - 80000000,
      host: 'Desk Trader Omar',
      kind: 'education',
      streamTitle: 'Session recap — failed breakout',
    },
  ];
}

function emptyState() {
  return {
    version: 1,
    streams: seedCatalog(),
    chat: {},
    follows: [],
    likes: [],
    reports: [],
    moments: [],
    clips: seedClips(),
  };
}

let cache = null;

function read() {
  if (cache) return cache;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (raw && Array.isArray(raw.streams) && raw.streams.length) {
      cache = {
        version: 1,
        streams: raw.streams,
        chat: raw.chat && typeof raw.chat === 'object' ? raw.chat : {},
        follows: Array.isArray(raw.follows) ? raw.follows : [],
        likes: Array.isArray(raw.likes) ? raw.likes : [],
        reports: Array.isArray(raw.reports) ? raw.reports : [],
        moments: Array.isArray(raw.moments) ? raw.moments : [],
        clips: Array.isArray(raw.clips) ? raw.clips : [],
      };
      if (!cache.clips) cache.clips = [];
      seedCatalog().forEach((s) => {
        if (!cache.streams.some((x) => x.id === s.id)) cache.streams.push(s);
      });
      seedClips().forEach((c) => {
        if (!cache.clips.some((x) => x.id === c.id)) cache.clips.push(c);
      });
      return cache;
    }
  } catch {
    /* corrupt */
  }
  cache = emptyState();
  return cache;
}

function write() {
  try {
    const chatTrim = {};
    Object.entries(cache.chat).forEach(([id, msgs]) => {
      chatTrim[id] = (msgs || []).slice(-MAX_CHAT);
    });
    localStorage.setItem(
      KEY,
      JSON.stringify({
        version: 1,
        streams: cache.streams.slice(0, 80),
        chat: chatTrim,
        follows: cache.follows.slice(0, 80),
        likes: cache.likes.slice(0, 200),
        reports: cache.reports.slice(0, 80),
        moments: cache.moments.slice(0, 80),
        clips: (cache.clips || []).slice(0, MAX_CLIPS).map((c) => ({
          ...c,
          durationSec: Math.min(CLIP_MAX_SEC, Math.max(1, Number(c.durationSec) || 5)),
          src: String(c.src || '').includes('flower') || String(c.src || '').startsWith('blob:') || String(c.src || '').startsWith('http')
            ? DEMO_CLIP_SRC
            : c.src || DEMO_CLIP_SRC,
        })),
      })
    );
  } catch {
    /* quota */
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: snapshotStreams() }));
}

export function snapshotStreams() {
  const s = read();
  return {
    streams: s.streams.map((x) => ({ ...x, tags: [...(x.tags || [])], symbols: [...(x.symbols || [])] })),
    chat: s.chat,
    follows: [...s.follows],
    likes: [...s.likes],
    moments: [...s.moments],
    clips: (s.clips || []).map((c) => ({
      ...c,
      tags: [...(c.tags || [])],
      durationSec: Math.min(CLIP_MAX_SEC, Math.max(1, Number(c.durationSec) || 5)),
      src:
        String(c.src || '').includes('flower') || String(c.src || '').startsWith('http')
          ? DEMO_CLIP_SRC
          : c.src || DEMO_CLIP_SRC,
    })),
    demo: IS_DEMO_STREAM,
  };
}

export function subscribeStreams(handler) {
  const fn = (e) => handler(e.detail || snapshotStreams());
  window.addEventListener(EVENT, fn);
  return () => window.removeEventListener(EVENT, fn);
}

export function liveNow(viewerEmail) {
  return read().streams.filter((s) => {
    if (s.status !== 'live') return false;
    if (s.privacy === 'desk' && s.hostEmail !== viewerEmail) return false;
    return true;
  });
}

export function filterStreams(list, { query, kind, category, status, viewerEmail }) {
  const q = String(query || '').trim().toLowerCase();
  return list.filter((s) => {
    if (s.privacy === 'desk' && s.hostEmail !== viewerEmail) return false;
    if (kind && s.kind !== kind) return false;
    if (category && s.category !== category) return false;
    if (status && s.status !== status) return false;
    if (q) {
      const blob = `${s.title} ${s.host} ${(s.tags || []).join(' ')} ${(s.symbols || []).join(' ')} ${s.headline || ''}`.toLowerCase();
      if (!blob.includes(q)) return false;
    }
    return true;
  });
}

export function getStream(id) {
  return read().streams.find((s) => s.id === id) || null;
}

export function startStream({ title, kind, category, description, symbols, privacy, host, hostEmail, tags }) {
  const s = read();
  const existing = s.streams.find((x) => x.hostEmail === hostEmail && x.status === 'live' && !x.id.startsWith('desk-'));
  if (existing) return { ok: false, error: 'Ya tienes un live abierto — ciérralo primero' };
  const kindMeta = KINDS.find((k) => k.id === kind) || KINDS[0];
  const cats = CATEGORIES.find((c) => c.id === category);
  const entry = {
    id: uid('me'),
    title: String(title || '').trim().slice(0, 80) || `Live ${kindMeta.label}`,
    host: host || 'Desk host',
    hostEmail: hostEmail || '',
    kind: kindMeta.id,
    category: cats?.id || 'markets',
    status: 'live',
    demo: true,
    viewers: 1,
    likes: 0,
    tags: Array.isArray(tags) && tags.length ? tags : [kindMeta.label, cats?.label].filter(Boolean),
    symbols: String(symbols || '')
      .split(/[\s,]+/)
      .map((x) => x.toUpperCase())
      .filter(Boolean)
      .slice(0, 6),
    headline: String(description || '').slice(0, 120),
    impact: '',
    urgency: kindMeta.id === 'news' ? 'SCHEDULED' : '',
    description: String(description || '').slice(0, 400),
    privacy: privacy === 'desk' ? 'desk' : 'public',
    startedAt: Date.now(),
    signal: 'NEUTRAL',
    muted: false,
    chatMuted: false,
    camOff: false,
    micOff: false,
  };
  s.streams.unshift(entry);
  s.chat[entry.id] = [
    {
      id: uid('m'),
      author: 'desk',
      text: 'Live abierto · DEMO LIVE · contexto de mercado, no consejo financiero.',
      at: Date.now(),
      kind: 'system',
    },
  ];
  write();
  return { ok: true, stream: entry };
}

export function updateStream(id, patch) {
  const s = read();
  const i = s.streams.findIndex((x) => x.id === id);
  if (i < 0) return { ok: false, error: 'Stream no encontrado' };
  s.streams[i] = { ...s.streams[i], ...patch };
  write();
  return { ok: true, stream: s.streams[i] };
}

export function endStream(id) {
  const res = updateStream(id, { status: 'replay', endedAt: Date.now() });
  const existing = clipsFor(id);
  if (res.ok && !existing.some((c) => c.source === 'auto')) {
    queueClip({
      streamId: id,
      durationSec: 15,
      source: 'auto',
      title: 'Preview · 15s',
    });
  }
  return res;
}

export function getChat(id) {
  return [...(read().chat[id] || [])];
}

export function postChat(id, { author, text, kind = 'user' }) {
  const body = String(text || '').trim().slice(0, 240);
  if (!body) return { ok: false, error: 'Mensaje vacío' };
  const s = read();
  const st = s.streams.find((x) => x.id === id);
  if (st?.chatMuted && kind === 'user') return { ok: false, error: 'Chat en slow/mute del host' };
  const msg = { id: uid('m'), author: author || 'viewer', text: body, at: Date.now(), kind };
  s.chat[id] = [...(s.chat[id] || []), msg].slice(-MAX_CHAT);
  write();
  return { ok: true, msg };
}

export function seedChatTick(id) {
  const s = read();
  const st = s.streams.find((x) => x.id === id);
  if (!st || st.status !== 'live') return;
  const lines = st.kind === 'news'
    ? ['Headline on the wire', 'Watch the 2y', 'Not advice — just tape', 'Impact on duration?']
    : ['Bid holding', 'Size on the offer', 'Wait for the close', 'Delta fading'];
  const bots = ['tape', 'macro', 'desk', 'risk'];
  postChat(id, {
    author: bots[Math.floor(Math.random() * bots.length)],
    text: lines[Math.floor(Math.random() * lines.length)],
    kind: 'sim',
  });
  if (st.viewers != null) {
    st.viewers = Math.max(1, st.viewers + Math.round((Math.random() - 0.4) * 8));
    write();
  }
}

export function toggleFollow(host) {
  const s = read();
  const i = s.follows.indexOf(host);
  if (i >= 0) s.follows.splice(i, 1);
  else s.follows.push(host);
  write();
  return s.follows.includes(host);
}

export function toggleLike(id) {
  const s = read();
  const key = id;
  const i = s.likes.indexOf(key);
  const st = s.streams.find((x) => x.id === id);
  if (i >= 0) {
    s.likes.splice(i, 1);
    if (st) st.likes = Math.max(0, (st.likes || 0) - 1);
  } else {
    s.likes.push(key);
    if (st) st.likes = (st.likes || 0) + 1;
  }
  write();
  return s.likes.includes(key);
}

export function reportStream(id, reason) {
  const s = read();
  s.reports.unshift({ id: uid('r'), streamId: id, reason: String(reason || 'report'), at: Date.now() });
  write();
  return { ok: true };
}

export function markMoment(streamId, note) {
  const s = read();
  const st = s.streams.find((x) => x.id === streamId);
  const moment = {
    id: uid('mm'),
    streamId,
    at: Date.now(),
    offsetSec: st?.startedAt ? Math.round((Date.now() - st.startedAt) / 1000) : 0,
    note: String(note || '').slice(0, 200),
    symbols: [...(st?.symbols || [])],
    title: st?.title || '',
  };
  s.moments.unshift(moment);
  write();
  return moment;
}

export function relatedLives(symbol, viewerEmail) {
  if (!symbol) return liveNow(viewerEmail);
  const u = String(symbol).toUpperCase();
  return liveNow(viewerEmail).filter((s) =>
    (s.symbols || []).some((x) => x === u || u.startsWith(x) || x.startsWith(u.replace('USD', '')))
  );
}

export function queueWatchLive(partial) {
  try {
    sessionStorage.setItem(PENDING_KEY, JSON.stringify(partial || {}));
  } catch {
    /* */
  }
  window.dispatchEvent(new CustomEvent('qnv:stream-pending'));
}

export function consumeWatchLive() {
  try {
    const raw = sessionStorage.getItem(PENDING_KEY);
    sessionStorage.removeItem(PENDING_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function bumpViewers(id) {
  const s = read();
  const st = s.streams.find((x) => x.id === id);
  if (!st) return;
  st.viewers = (st.viewers || 0) + 1;
  write();
}

export function pickWatchTarget(partial = {}) {
  const email = partial.viewerEmail;
  const lives = liveNow(email);
  if (partial.id) return getStream(partial.id);
  if (partial.symbol) {
    const rel = relatedLives(partial.symbol, email);
    if (partial.prefer === 'news') {
      return rel.find((s) => s.kind === 'news') || rel[0] || lives.find((s) => s.kind === 'news') || lives[0] || null;
    }
    return rel[0] || lives[0] || null;
  }
  if (partial.prefer === 'news') return lives.find((s) => s.kind === 'news') || lives[0] || null;
  return lives[0] || null;
}

export function watchlistLiveHits(symbols, viewerEmail) {
  const set = new Set((symbols || []).map((s) => String(s).toUpperCase()));
  if (!set.size) return [];
  return liveNow(viewerEmail).filter((st) => (st.symbols || []).some((x) => set.has(String(x).toUpperCase())));
}

export function ensureWelcome(id) {
  if (getChat(id).length) return;
  postChat(id, {
    author: 'desk',
    text: 'Sala abierta. Noticias y tesis de mercado — contexto para operar, no consejo financiero.',
    kind: 'system',
  });
}

export function fmtViewers(n) {
  const v = Number(n) || 0;
  if (v >= 1000) return `${(v / 1000).toFixed(1)}k`;
  return String(v);
}

export function fmtElapsed(startedAt) {
  if (!startedAt) return '—';
  const sec = Math.max(0, Math.round((Date.now() - startedAt) / 1000));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function kindBadge(kind) {
  if (kind === 'news') return 'NEWS';
  if (kind === 'education') return 'EDU';
  return 'TRADER';
}

export function fmtClipDuration(sec) {
  const n = Math.min(CLIP_MAX_SEC, Math.max(0, Math.round(Number(sec) || 0)));
  return `0:${String(n).padStart(2, '0')}`;
}

export function clampClipDuration(sec) {
  const n = Math.round(Number(sec));
  if (!Number.isFinite(n) || n < 1) return { ok: false, error: 'Duración inválida' };
  if (n > CLIP_MAX_SEC) return { ok: false, error: CLIP_OVER_LIMIT_MSG };
  return { ok: true, durationSec: n };
}

export function clipsFor(streamId) {
  return (read().clips || []).filter((c) => c.streamId === streamId);
}

export function recentClips({ limit = 12, status } = {}) {
  return (read().clips || [])
    .filter((c) => (status ? c.status === status : true))
    .slice()
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    .slice(0, limit);
}

export function getClip(id) {
  return (read().clips || []).find((c) => c.id === id) || null;
}

function finishClip(id, patch) {
  const s = read();
  if (!s.clips) s.clips = [];
  const i = s.clips.findIndex((c) => c.id === id);
  if (i < 0) return;
  s.clips[i] = { ...s.clips[i], ...patch };
  write();
}

export function retryClip(id) {
  const clip = getClip(id);
  if (!clip) return { ok: false, error: 'Clip no encontrado' };
  finishClip(id, { status: 'processing', error: '' });
  scheduleClipReady(id);
  return { ok: true };
}

function scheduleClipReady(id) {
  const prev = CLIP_TIMERS.get(id);
  if (prev) clearTimeout(prev);
  const t = setTimeout(() => {
    CLIP_TIMERS.delete(id);
    const clip = getClip(id);
    if (!clip || clip.status !== 'processing') return;
    finishClip(id, {
      status: 'ready',
      src: DEMO_CLIP_SRC,
      demo: true,
    });
  }, 900);
  CLIP_TIMERS.set(id, t);
}

/**
 * Queue a highlight clip. Never stores duration > 30s.
 * DEMO: processing → ready with sample src. TODO(provider): Mux / Cloudflare clip API.
 */
export function queueClip({
  streamId,
  durationSec,
  source = 'last',
  title,
  tags,
  symbol,
  momentId,
}) {
  const cap = clampClipDuration(durationSec);
  if (!cap.ok) return cap;
  const s = read();
  const st = s.streams.find((x) => x.id === streamId);
  if (!st) return { ok: false, error: 'Stream no encontrado' };
  if (!s.clips) s.clips = [];
  let offsetSec = 0;
  if (source === 'moment' && momentId) {
    const moment = s.moments.find((m) => m.id === momentId && m.streamId === streamId);
    if (!moment) return { ok: false, error: 'Momento no encontrado — marca uno primero' };
    offsetSec = moment.offsetSec || 0;
  } else if (st.startedAt) {
    offsetSec = Math.max(0, Math.round((Date.now() - st.startedAt) / 1000) - cap.durationSec);
  }
  const tagList = String(tags || '')
    .split(/[\s,]+/)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 6);
  const clip = {
    id: uid('cl'),
    streamId,
    title: String(title || '').trim().slice(0, 80) || `${st.title} · ${fmtClipDuration(cap.durationSec)}`,
    tags: tagList,
    symbol: String(symbol || st.symbols?.[0] || '').toUpperCase().slice(0, 12),
    durationSec: cap.durationSec,
    source: source === 'moment' ? 'moment' : source === 'auto' ? 'auto' : 'last',
    momentId: momentId || null,
    offsetSec,
    status: 'processing',
    demo: true,
    src: '',
    createdAt: Date.now(),
    host: st.host,
    kind: st.kind,
    streamTitle: st.title,
  };
  s.clips.unshift(clip);
  write();
  scheduleClipReady(clip.id);
  return { ok: true, clip };
}

export function momentsFor(streamId) {
  return (read().moments || []).filter((m) => m.streamId === streamId).slice(0, 20);
}
