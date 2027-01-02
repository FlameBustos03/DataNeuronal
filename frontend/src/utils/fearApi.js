/**
 * Client for QuantBoard read-only World Fear intelligence endpoints (DN-17 / DN-18).
 * Uses only the existing backend API base URL (no new network origins).
 * Never labels any response or row as LIVE.
 */

const API_BASE_URL = (process.env.REACT_APP_API_URL || 'http://localhost:5001/api').replace(/\/+$/, '');

const ISO_RE = /^[A-Z]{2}$/;
const ALLOWED_LABELS = new Set(['DAILY', 'CONTEXT', 'DELAYED', 'REF']);

export const FEAR_TOPICS = [
  { id: 'ALL', label: 'Todos los temas' },
  { id: 'war', label: 'Guerra y conflictos' },
  { id: 'tariffs', label: 'Aranceles y comercio' },
  { id: 'inflation', label: 'Inflación' },
  { id: 'central_banks', label: 'Bancos centrales' },
  { id: 'banking_stress', label: 'Estrés bancario' },
  { id: 'elections', label: 'Elecciones' },
];

export const COUNTRY_REGIONS = {
  US: { id: 'NA', label: 'Norteamérica' },
  GB: { id: 'EU', label: 'Europa' },
  DE: { id: 'EU', label: 'Europa' },
  FR: { id: 'EU', label: 'Europa' },
  IT: { id: 'EU', label: 'Europa' },
  ES: { id: 'EU', label: 'Europa' },
  NL: { id: 'EU', label: 'Europa' },
  EZ: { id: 'EU', label: 'Europa' },
  JP: { id: 'APAC', label: 'Asia-Pacífico' },
  CN: { id: 'APAC', label: 'Asia-Pacífico' },
  IN: { id: 'APAC', label: 'Asia-Pacífico' },
  BR: { id: 'LATAM', label: 'Latinoamérica' },
  MX: { id: 'LATAM', label: 'Latinoamérica' },
};

export function cleanText(value, maxLen = 120) {
  if (value === null || value === undefined) return '';
  const stripped = String(value).replace(/[\u0000-\u001F\u007F]/g, '').trim();
  return stripped.length > maxLen ? stripped.slice(0, maxLen) : stripped;
}

/**
 * Enforce DN-04 honesty contract on the client:
 * World Fear data is DAILY / CONTEXT and must never be presented as LIVE.
 */
export function sanitizeFearLabel(label, fallback = 'CONTEXT') {
  const upper = cleanText(label, 24).toUpperCase();
  if (upper === 'LIVE' || !ALLOWED_LABELS.has(upper)) {
    return fallback;
  }
  return upper;
}

export function formatFreshness(freshnessSeconds) {
  if (freshnessSeconds === null || freshnessSeconds === undefined) return '—';
  const secs = Number(freshnessSeconds);
  if (!Number.isFinite(secs) || secs < 0) return '—';
  const rounded = Math.round(secs);
  if (rounded < 60) return `${rounded}s`;
  if (rounded < 3600) return `${Math.floor(rounded / 60)}m`;
  if (rounded < 86400) {
    const h = Math.floor(rounded / 3600);
    const m = Math.floor((rounded % 3600) / 60);
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  }
  const d = Math.floor(rounded / 86400);
  const h = Math.floor((rounded % 86400) / 3600);
  return h > 0 ? `${d}d ${h}h` : `${d}d`;
}

export function formatAsOf(asOf) {
  const text = cleanText(asOf, 40);
  if (!text) return '—';
  return text.replace('T', ' ').replace('Z', ' UTC');
}

export function classifyFearLevel(fearIndex, lowConfidence = false) {
  if (fearIndex === null || fearIndex === undefined || !Number.isFinite(Number(fearIndex))) {
    return {
      key: 'none',
      label: lowConfidence ? 'Baja confianza' : 'Sin índice',
      symbol: '○',
      tone: 'muted',
    };
  }
  const z = Number(fearIndex);
  if (z >= 1.0) {
    return { key: 'high', label: 'Miedo alto', symbol: '▲', tone: 'sell' };
  }
  if (z >= 0.25) {
    return { key: 'elevated', label: 'Elevado', symbol: '△', tone: 'warning' };
  }
  if (z <= -0.25) {
    return { key: 'calm', label: 'Calma', symbol: '▼', tone: 'buy' };
  }
  return { key: 'neutral', label: 'Neutral', symbol: '◆', tone: 'primary' };
}

export function getRegionForIso(iso) {
  const code = cleanText(iso, 4).toUpperCase();
  return COUNTRY_REGIONS[code] || { id: 'GLOBAL', label: 'Global' };
}

function normalizeRow(row) {
  const iso = cleanText(row?.iso, 4).toUpperCase();
  const fearVal =
    row?.fear_index === null || row?.fear_index === undefined
      ? null
      : Number.isFinite(Number(row.fear_index))
      ? Number(row.fear_index)
      : null;
  const nDocs = Number.isFinite(Number(row?.n_docs)) ? Math.max(0, Math.trunc(Number(row.n_docs))) : 0;
  return {
    iso,
    name: cleanText(row?.name || iso, 80),
    topic: cleanText(row?.topic || 'ALL', 40),
    date: cleanText(row?.date, 16),
    fear_index: fearVal,
    n_docs: nDocs,
    neg_tone: Number.isFinite(Number(row?.neg_tone)) ? Number(row.neg_tone) : null,
    fear_share: Number.isFinite(Number(row?.fear_share)) ? Number(row.fear_share) : null,
    label: sanitizeFearLabel(row?.label, 'DAILY'),
    low_confidence: Boolean(row?.low_confidence),
  };
}

function normalizeEnvelope(raw) {
  const sources = Array.isArray(raw?.sources)
    ? raw.sources.map((s) => cleanText(s, 40)).filter(Boolean)
    : [];
  const freshness = Number.isFinite(Number(raw?.freshness_s)) ? Number(raw.freshness_s) : null;
  return {
    label: sanitizeFearLabel(raw?.label, 'CONTEXT'),
    index_label: sanitizeFearLabel(raw?.index_label, 'DAILY'),
    as_of: cleanText(raw?.as_of, 40),
    captured_at: cleanText(raw?.captured_at, 40),
    freshness_s: freshness,
    sources,
  };
}

async function getJson(path, params = {}, { signal, fetcher } = {}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      qs.set(k, String(v));
    }
  });
  const query = qs.toString();
  const url = `${API_BASE_URL}${path}${query ? `?${query}` : ''}`;
  const fetchImpl = fetcher || globalThis.fetch;
  if (typeof fetchImpl !== 'function') {
    throw new Error('Fetch API is unavailable');
  }
  const resp = await fetchImpl(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!resp.ok) {
    throw new Error(`Fear API error (${resp.status})`);
  }
  return resp.json();
}

export async function fetchFearWorld({
  topic = 'ALL',
  date,
  asOf,
  limit = 50,
  offset = 0,
  signal,
  fetcher,
} = {}) {
  const safeTopic = cleanText(topic || 'ALL', 40);
  const raw = await getJson(
    '/fear/world',
    { topic: safeTopic, date, as_of: asOf, limit, offset },
    { signal, fetcher }
  );
  const env = normalizeEnvelope(raw);
  const countries = Array.isArray(raw?.countries) ? raw.countries.map(normalizeRow) : [];
  return {
    ...env,
    date: cleanText(raw?.date, 16),
    topic: cleanText(raw?.topic || safeTopic, 40),
    total: Number.isFinite(Number(raw?.total)) ? Number(raw.total) : countries.length,
    countries,
  };
}

export async function fetchFearCountry(
  iso,
  { topic = 'ALL', from, to, asOf, limit = 50, offset = 0, signal, fetcher } = {}
) {
  const code = cleanText(iso, 4).toUpperCase();
  if (!ISO_RE.test(code)) {
    throw new Error(`Invalid ISO code: ${code}`);
  }
  const safeTopic = cleanText(topic || 'ALL', 40);
  const raw = await getJson(
    `/fear/country/${encodeURIComponent(code)}`,
    { topic: safeTopic, from, to, as_of: asOf, limit, offset },
    { signal, fetcher }
  );
  const env = normalizeEnvelope(raw);
  const series = Array.isArray(raw?.series) ? raw.series.map(normalizeRow) : [];
  return {
    ...env,
    iso: cleanText(raw?.iso || code, 4).toUpperCase(),
    name: cleanText(raw?.name || code, 80),
    topic: cleanText(raw?.topic || safeTopic, 40),
    from: cleanText(raw?.from, 16),
    to: cleanText(raw?.to, 16),
    total: Number.isFinite(Number(raw?.total)) ? Number(raw.total) : series.length,
    series,
  };
}

export async function fetchFearTopics(
  iso,
  { date, asOf, limit = 50, offset = 0, signal, fetcher } = {}
) {
  const code = cleanText(iso, 4).toUpperCase();
  if (!ISO_RE.test(code)) {
    throw new Error(`Invalid ISO code: ${code}`);
  }
  const raw = await getJson(
    '/fear/topics',
    { iso: code, date, as_of: asOf, limit, offset },
    { signal, fetcher }
  );
  const env = normalizeEnvelope(raw);
  const topics = Array.isArray(raw?.topics)
    ? raw.topics.map((t) => ({
        topic: cleanText(t?.topic, 40),
        fear_index:
          t?.fear_index === null || t?.fear_index === undefined
            ? null
            : Number.isFinite(Number(t.fear_index))
            ? Number(t.fear_index)
            : null,
        n_docs: Number.isFinite(Number(t?.n_docs)) ? Math.max(0, Math.trunc(Number(t.n_docs))) : 0,
        label: sanitizeFearLabel(t?.label, 'DAILY'),
        low_confidence: Boolean(t?.low_confidence),
        keywords: Array.isArray(t?.keywords)
          ? t.keywords.map((kw) => cleanText(kw, 40)).filter(Boolean)
          : [],
      }))
    : [];
  return {
    ...env,
    iso: cleanText(raw?.iso || code, 4).toUpperCase(),
    date: cleanText(raw?.date, 16),
    total: Number.isFinite(Number(raw?.total)) ? Number(raw.total) : topics.length,
    topics,
  };
}
