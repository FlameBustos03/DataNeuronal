/**
 * QuantumNeuronalView — Desk Notebook (trade journal).
 * Local, persistent. Never invents PnL. Unique journal of the desk (Chart + Notebook).
 */

const KEY = 'qnv_notebook_v1';
const PENDING_KEY = 'qnv_notebook_pending';
const EVENT = 'qnv:notebook';
const MAX_ENTRIES = 400;
const MAX_IMAGE_BYTES = 380_000;

export const SETUP_TAGS = [
  'breakout',
  'FVG',
  'CHoCH',
  'Fib',
  'scalp',
  'swing',
  'mean-reversion',
  'liquidity',
  'news',
  'quant',
  'live',
];

export const CONFLUENCE_OPTS = [
  { id: 'tree', label: 'Tree signal' },
  { id: 'quant', label: 'Quant collapse' },
  { id: 'sr', label: 'S/R' },
  { id: 'volume', label: 'Volumen' },
  { id: 'news', label: 'News' },
  { id: 'flow', label: 'Order flow' },
  { id: 'session', label: 'Session' },
  { id: 'live', label: 'Live desk' },
];

export const EMOTION_TAGS = ['plan-seguido', 'FOMO', 'early-exit', 'held-too-long', 'disciplinado', 'revenge'];

export const TEMPLATES = [
  {
    id: 'win-breakout',
    label: 'Winning breakout',
    patch: {
      title: 'Breakout con seguimiento',
      setup: 'breakout',
      tags: ['breakout'],
      status: 'draft',
      why: '',
      notes: 'Nivel, volumen de ruptura y si el retest aguantó.',
    },
  },
  {
    id: 'fail-fakeout',
    label: 'Failed fakeout',
    patch: {
      title: 'Fakeout — invalidación',
      setup: 'liquidity',
      tags: ['liquidity', 'breakout'],
      status: 'draft',
      why: '',
      notes: 'Por qué el quiebre era trampa y dónde corté.',
    },
  },
  {
    id: 'quant-win',
    label: 'Quant confluence win',
    patch: {
      title: 'Confluencia QUANT',
      setup: 'quant',
      tags: ['quant'],
      confluences: ['quant', 'tree'],
      status: 'draft',
      why: '',
      notes: 'Colapso COMPRA/VENTA + confluencias que coincidieron.',
    },
  },
];

function uid() {
  return `nb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function todayIso() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function emptyProfile() {
  return {
    traderName: '',
    desk: '',
    firm: '',
    executiveSummary: '',
    lessons: '',
  };
}

export function emptyEntry(partial = {}) {
  return {
    id: uid(),
    createdAt: Date.now(),
    updatedAt: Date.now(),
    title: '',
    sessionDate: todayIso(),
    symbol: '',
    side: '',
    setup: '',
    tags: [],
    entryPrice: '',
    exitPrice: '',
    size: '',
    risk: '',
    pnlUsd: '',
    pnlPct: '',
    rMultiple: '',
    why: '',
    confluences: [],
    emotion: 3,
    emotionTags: [],
    notes: '',
    images: [],
    status: 'draft',
    presentable: false,
    source: '',
    paperFillId: null,
    ...partial,
  };
}

function emptyState() {
  return { version: 1, profile: emptyProfile(), entries: [] };
}

let cache = null;

function read() {
  if (cache) return cache;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (raw && typeof raw === 'object' && Array.isArray(raw.entries)) {
      cache = {
        version: 1,
        profile: { ...emptyProfile(), ...(raw.profile || {}) },
        entries: raw.entries,
      };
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
    localStorage.setItem(
      KEY,
      JSON.stringify({
        version: 1,
        profile: cache.profile,
        entries: cache.entries.slice(0, MAX_ENTRIES),
      })
    );
  } catch {
    /* quota */
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: snapshotNotebook() }));
}

export function snapshotNotebook() {
  const s = read();
  return {
    profile: { ...s.profile },
    entries: s.entries.map((e) => ({ ...e, tags: [...(e.tags || [])], confluences: [...(e.confluences || [])], emotionTags: [...(e.emotionTags || [])], images: [...(e.images || [])] })),
  };
}

export function subscribeNotebook(handler) {
  const fn = (e) => handler(e.detail || snapshotNotebook());
  window.addEventListener(EVENT, fn);
  return () => window.removeEventListener(EVENT, fn);
}

export function saveProfile(patch) {
  const s = read();
  s.profile = { ...s.profile, ...patch };
  write();
  return s.profile;
}

export function upsertEntry(entry) {
  const s = read();
  const next = normalizeEntry(entry);
  const idx = s.entries.findIndex((e) => e.id === next.id);
  if (idx >= 0) s.entries[idx] = next;
  else s.entries.unshift(next);
  write();
  return next;
}

export function removeEntry(id) {
  const s = read();
  s.entries = s.entries.filter((e) => e.id !== id);
  write();
}

export function duplicateEntry(id) {
  const s = read();
  const src = s.entries.find((e) => e.id === id);
  if (!src) return null;
  const copy = normalizeEntry({
    ...src,
    id: uid(),
    title: src.title ? `${src.title} (copia)` : 'Copia',
    createdAt: Date.now(),
    updatedAt: Date.now(),
    status: 'draft',
    presentable: false,
    paperFillId: null,
  });
  s.entries.unshift(copy);
  write();
  return copy;
}

/** 1-click journal from Chart — saves here, does not jump to Notebook. */
export function journalSetup({
  symbol,
  setup,
  notes,
  side,
  source = 'chart',
  title,
  confluences,
} = {}) {
  const sym = String(symbol || '').toUpperCase();
  const action = setup || 'setup';
  return upsertEntry(
    emptyEntry({
      symbol: sym,
      setup: typeof action === 'string' ? action.toLowerCase() : '',
      notes: notes || '',
      why: notes || '',
      side: side === 'SELL' || side === 'BUY' ? side : '',
      source,
      title: title || (sym ? `${sym} · ${action}` : 'Setup'),
      tags: typeof action === 'string' && action ? [action.toLowerCase()] : [],
      confluences: Array.isArray(confluences) ? confluences : ['quant'],
      status: 'draft',
    })
  );
}

export function queueNotebookDraft(partial) {
  try {
    sessionStorage.setItem(PENDING_KEY, JSON.stringify(partial || {}));
  } catch {
    /* private mode */
  }
  window.dispatchEvent(new CustomEvent('qnv:notebook-pending'));
}

export function consumePendingDraft() {
  try {
    const raw = sessionStorage.getItem(PENDING_KEY);
    sessionStorage.removeItem(PENDING_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    if (!p || typeof p !== 'object') return null;
    const entry = emptyEntry({
      symbol: p.symbol ? String(p.symbol).toUpperCase() : '',
      side: p.side === 'SELL' || p.side === 'BUY' ? p.side : '',
      setup: p.setup || '',
      tags: Array.isArray(p.tags) ? p.tags : p.setup ? [p.setup] : [],
      title: p.title || (p.symbol ? `${p.symbol} · sesión` : ''),
      notes: p.notes || '',
      why: p.why || '',
      source: p.source || '',
      confluences: Array.isArray(p.confluences) ? p.confluences : [],
    });
    return upsertEntry(entry);
  } catch {
    return null;
  }
}

export function draftFromPaperFill(fill) {
  if (!fill?.id) return null;
  const s = read();
  if (s.entries.some((e) => e.paperFillId === fill.id)) return null;
  const closeSide = fill.side === 'BUY' || fill.side === 'SELL' ? fill.side : '';
  const openSide = closeSide === 'BUY' ? 'SELL' : closeSide === 'SELL' ? 'BUY' : '';
  const pnl = Number(fill.pnl);
  const entry = emptyEntry({
    title: `Paper flatten · ${fill.symbol || ''}`.trim(),
    symbol: fill.symbol || '',
    side: openSide,
    exitPrice: fill.price != null ? String(fill.price) : '',
    size: fill.qty != null ? String(fill.qty) : '',
    pnlUsd: Number.isFinite(pnl) ? String(Number(pnl.toFixed(2))) : '',
    source: 'paper',
    paperFillId: fill.id,
    notes: `Borrador auto al flatten PAPER. Completa entrada, % y el porqué.`,
    status: 'draft',
  });
  s.entries.unshift(entry);
  write();
  return entry;
}

export function numOrEmpty(v) {
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export function impliedPnlPct(entry) {
  const direct = numOrEmpty(entry.pnlPct);
  if (direct != null) return direct;
  const a = numOrEmpty(entry.entryPrice);
  const b = numOrEmpty(entry.exitPrice);
  if (a == null || b == null || a === 0) return null;
  if (entry.side === 'SELL') return ((a - b) / a) * 100;
  if (entry.side === 'BUY') return ((b - a) / a) * 100;
  return ((b - a) / a) * 100;
}

export function outcomeOf(entry) {
  const pct = impliedPnlPct(entry);
  if (pct == null) return 'open';
  if (pct > 0.0001) return 'win';
  if (pct < -0.0001) return 'loss';
  return 'be';
}

function normalizeEntry(raw) {
  const e = { ...emptyEntry(), ...raw };
  e.id = e.id || uid();
  e.updatedAt = Date.now();
  e.symbol = String(e.symbol || '').toUpperCase();
  e.side = e.side === 'BUY' || e.side === 'SELL' ? e.side : '';
  e.status = e.status === 'final' ? 'final' : 'draft';
  e.presentable = Boolean(e.presentable);
  e.tags = Array.isArray(e.tags) ? e.tags.filter(Boolean) : [];
  e.confluences = Array.isArray(e.confluences) ? e.confluences.filter(Boolean) : [];
  e.emotionTags = Array.isArray(e.emotionTags) ? e.emotionTags.filter(Boolean) : [];
  e.images = Array.isArray(e.images) ? e.images.slice(0, 2) : [];
  e.emotion = Math.min(5, Math.max(1, Number(e.emotion) || 3));
  e.title = String(e.title || '').slice(0, 120);
  e.why = String(e.why || '').slice(0, 4000);
  e.notes = String(e.notes || '').slice(0, 8000);
  return e;
}

export function validateForFinal(entry) {
  const errors = [];
  if (!String(entry.title || '').trim()) errors.push('Título requerido');
  if (!String(entry.why || '').trim()) errors.push('El “por qué” es obligatorio en Final / PDF');
  if (impliedPnlPct(entry) == null) errors.push('PnL % requerido (o entrada/salida para calcularlo)');
  return errors;
}

export function periodRange(period, customFrom, customTo) {
  const now = new Date();
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).getTime();
  if (period === 'today') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    return { start, end, label: 'Hoy' };
  }
  if (period === 'week') {
    const start = end - 7 * 86400000;
    return { start, end, label: 'Últimos 7 días' };
  }
  if (period === 'month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    return { start, end, label: 'Mes en curso' };
  }
  const from = customFrom ? new Date(`${customFrom}T00:00:00`).getTime() : 0;
  const to = customTo ? new Date(`${customTo}T23:59:59`).getTime() : end;
  return { start: from, end: to, label: `${customFrom || '…'} → ${customTo || '…'}` };
}

export function entryStamp(entry) {
  if (entry.sessionDate) {
    const t = new Date(`${entry.sessionDate}T12:00:00`).getTime();
    if (Number.isFinite(t)) return t;
  }
  return Number(entry.createdAt) || 0;
}

export function filterEntries(entries, { period, customFrom, customTo, symbol, side, result, setup, query, finalsOnly, presentableOnly }) {
  const range = periodRange(period || 'month', customFrom, customTo);
  const q = String(query || '').trim().toLowerCase();
  return entries.filter((e) => {
    const t = entryStamp(e);
    if (t < range.start || t > range.end) return false;
    if (symbol && e.symbol !== String(symbol).toUpperCase()) return false;
    if (side && e.side !== side) return false;
    if (setup && e.setup !== setup && !(e.tags || []).includes(setup)) return false;
    if (result && result !== 'all' && outcomeOf(e) !== result) return false;
    if (finalsOnly && e.status !== 'final') return false;
    if (presentableOnly && !e.presentable) return false;
    if (q) {
      const blob = `${e.title} ${e.symbol} ${e.setup} ${e.why} ${e.notes} ${(e.tags || []).join(' ')}`.toLowerCase();
      if (!blob.includes(q)) return false;
    }
    return true;
  });
}

function mean(arr) {
  if (!arr.length) return null;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

export function computePerformance(entries) {
  const scored = entries
    .map((e) => ({ e, pct: impliedPnlPct(e), usd: numOrEmpty(e.pnlUsd) }))
    .filter((x) => x.pct != null);
  const wins = scored.filter((x) => x.pct > 0.0001);
  const losses = scored.filter((x) => x.pct < -0.0001);
  const netPct = scored.reduce((a, x) => a + x.pct, 0);
  const usdList = scored.map((x) => x.usd).filter((n) => n != null);
  const netUsd = usdList.length ? usdList.reduce((a, b) => a + b, 0) : null;
  const winUsd = wins.map((x) => (x.usd != null ? x.usd : x.pct)).reduce((a, b) => a + Math.max(0, b), 0);
  const lossUsd = losses.map((x) => (x.usd != null ? Math.abs(x.usd) : Math.abs(x.pct))).reduce((a, b) => a + b, 0);
  const best = scored.reduce((m, x) => (!m || x.pct > m.pct ? x : m), null);
  const worst = scored.reduce((m, x) => (!m || x.pct < m.pct ? x : m), null);

  const bySetup = {};
  const bySymbol = {};
  scored.forEach((x) => {
    const sk = x.e.setup || 'sin-setup';
    bySetup[sk] = (bySetup[sk] || 0) + x.pct;
    const sy = x.e.symbol || '—';
    bySymbol[sy] = (bySymbol[sy] || 0) + x.pct;
  });

  return {
    count: entries.length,
    scored: scored.length,
    wins: wins.length,
    losses: losses.length,
    be: scored.length - wins.length - losses.length,
    netPct,
    netUsd,
    winRate: scored.length ? (wins.length / scored.length) * 100 : null,
    avgWinPct: mean(wins.map((x) => x.pct)),
    avgLossPct: mean(losses.map((x) => x.pct)),
    profitFactor: lossUsd > 0 ? winUsd / lossUsd : wins.length && !losses.length ? Infinity : null,
    best: best ? { id: best.e.id, title: best.e.title, symbol: best.e.symbol, pct: best.pct } : null,
    worst: worst ? { id: worst.e.id, title: worst.e.title, symbol: worst.e.symbol, pct: worst.pct } : null,
    bySetup: Object.entries(bySetup).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])),
    bySymbol: Object.entries(bySymbol).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])),
  };
}

export function whyBullets(entries, limit = 5) {
  return entries
    .filter((e) => String(e.why || '').trim())
    .sort((a, b) => Math.abs(impliedPnlPct(b) || 0) - Math.abs(impliedPnlPct(a) || 0))
    .slice(0, limit)
    .map((e) => {
      const pct = impliedPnlPct(e);
      const tag = pct == null ? '' : ` (${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%)`;
      return `${e.symbol || e.title || 'Trade'}${tag}: ${String(e.why).trim()}`;
    });
}

export function resizeImageFile(file) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type?.startsWith('image/')) {
      reject(new Error('Solo imágenes'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen'));
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 1280;
        const scale = Math.min(1, maxW / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        let quality = 0.82;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > MAX_IMAGE_BYTES && quality > 0.4) {
          quality -= 0.12;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        if (dataUrl.length > MAX_IMAGE_BYTES * 1.4) {
          reject(new Error('Imagen demasiado pesada para localStorage'));
          return;
        }
        resolve({ name: file.name || 'shot.jpg', dataUrl });
      };
      img.onerror = () => reject(new Error('Imagen inválida'));
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
