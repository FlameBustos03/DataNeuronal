import {
  Atom,
  BarChart3,
  BookOpen,
  CandlestickChart,
  Library,
  Compass,
  Globe,
  Grid3x3,
  Activity,
  MessagesSquare,
  Network,
  Radio,
  Scan,
  Video,
  Waves,
} from 'lucide-react';

/**
 * Single source of truth for QuantumNeuronalView information architecture.
 * Sidebar, TopBar, Command Palette, ContextRail and StatusLine all read this.
 *
 * Section ids stay stable (main, bubbles, heatmaps, …) so hotkeys, aliases and
 * persisted links keep working. `notifications` is an alias: it opens the alert
 * menu on the Market chart (App SECTION_ALIASES).
 */

export const FAMILIES = [
  { id: 'trade', label: 'Trade', hint: 'Ver precio, operar paper, vigilar', home: 'main' },
  { id: 'intelligence', label: 'Intelligence', hint: 'Árbol, mapa y noticias', home: 'bubbles' },
  { id: 'analyze', label: 'Analyze', hint: 'Veredicto y por qué', home: 'quant' },
  { id: 'live', label: 'Live', hint: 'Broadcast y salas', home: 'stream' },
  { id: 'desk', label: 'Desk', hint: 'Registro, PDF y mapa', home: 'notebook' },
];

export const MODULES = [
  {
    id: 'main',
    family: 'trade',
    icon: CandlestickChart,
    label: 'Market',
    sub: 'Chart + ticket',
    hint: 'M',
    what: 'Chart live, watchlist y ticket paper',
    now: 'Precio, sesgo y confluencia del símbolo activo',
    why: 'Aquí empiezas: ver el mercado antes de decidir',
    next: ['flow', 'quant', 'bubbles'],
  },
  {
    id: 'flow',
    family: 'trade',
    icon: Waves,
    label: 'FLOW',
    sub: 'Order flow + paper',
    hint: 'F',
    what: 'Liquidez L2, burbujas y ticket paper',
    now: 'Agresión bid/ask y tu posición paper',
    why: 'Confirma el lado con flujo, no solo con el chart',
    next: ['quant', 'notebook', 'main'],
  },
  {
    id: 'markets',
    family: 'trade',
    icon: Globe,
    label: 'Markets',
    sub: 'Universo por clase',
    hint: 'K',
    what: 'Universo de símbolos por clase y tema',
    now: 'Elige un ticker y ábrelo en Chart o FLOW',
    why: 'El desk no es un solo par: recorre el universo, ETFs incluidos',
    next: ['screener', 'main', 'heatmaps'],
  },
  {
    id: 'screener',
    family: 'trade',
    icon: Scan,
    label: 'Screener',
    sub: 'Setups + confluence',
    hint: 'G',
    what: 'Scanner de breakout, volumen y veredicto',
    now: 'Hits 24h + RSI Wilder 1h en el pack LIVE',
    why: 'No cazas setups a ojo: filtras y saltas a Chart/Tree',
    next: ['main', 'bubbles', 'quant'],
  },
  {
    id: 'bubbles',
    family: 'intelligence',
    icon: Network,
    label: 'Neural Tree',
    sub: 'Tree + Chart',
    hint: 'T',
    what: 'Mapa neuronal con chart y confluencia a la vez',
    now: 'Click un nodo LIVE: velas + veredicto sin cambiar de tab',
    why: 'El diferenciador: ves relaciones, no una lista',
    next: ['quant', 'screener', 'heatmaps'],
  },
  {
    id: 'heatmaps',
    family: 'intelligence',
    icon: Grid3x3,
    label: 'Heatmap',
    sub: '5×5 verde / rojo',
    hint: 'H',
    what: 'Matriz 5×5 de heat 24h',
    now: 'Quién lidera y quién sangra',
    why: 'Un vistazo de amplitud antes de zoom al árbol',
    next: ['screener', 'bubbles', 'quant'],
  },
  {
    id: 'intel',
    family: 'intelligence',
    icon: Radio,
    label: 'Intel',
    sub: 'News, flujo, riesgo',
    hint: 'I',
    what: 'Brief, calendar, news y régimen',
    now: 'Qué narrativa mueve el símbolo',
    why: 'El precio no vive solo: catalizadores y régimen',
    next: ['screener', 'main', 'stream'],
  },
  {
    id: 'quant',
    family: 'analyze',
    icon: Atom,
    label: 'QUANT',
    sub: 'Trading Cuántico',
    hint: 'Q',
    what: 'Veredicto cuántico + invalidación',
    now: 'Un veredicto: COMPRA / VENTA / ESPERAR / MIXTAS',
    why: 'Un colapso, no tres cards diciendo lo mismo',
    next: ['flow', 'notebook', 'analysis'],
  },
  {
    id: 'analysis',
    family: 'analyze',
    icon: BarChart3,
    label: 'Analysis',
    sub: 'Forecast + indicadores',
    hint: 'A',
    what: 'Forecast, indicadores, estructura y patrones',
    now: 'La mesa activa (Forecast, Confluence…)',
    why: 'Detalle del veredicto — tabs, no scroll infinito',
    next: ['quant', 'glossary', 'notebook'],
  },
  {
    id: 'glossary',
    family: 'analyze',
    icon: Library,
    label: 'Glosario',
    sub: 'Para qué sirve cada métrica',
    hint: 'L',
    what: 'Definición de métricas en uso y posibles',
    now: 'Qué mide, cómo leerla y dónde vive en el desk',
    why: 'Un número sin definición no es una decisión',
    next: ['analysis', 'quant', 'main'],
  },
  {
    id: 'stream',
    family: 'live',
    icon: Video,
    label: 'Stream',
    sub: 'Live Desk · clips',
    hint: 'V',
    what: 'Broadcast DEMO + clips ≤ 30s',
    now: 'Quién está on air y el highlight reciente',
    why: 'Contexto humano: cómo lo está leyendo el desk',
    next: ['intel', 'chats', 'notebook'],
  },
  {
    id: 'chats',
    family: 'live',
    icon: MessagesSquare,
    label: 'Chats',
    sub: 'Salas + pins',
    hint: 'C',
    what: 'Salas locales y pins de señal',
    now: 'Último COMPRA/VENTA anclado',
    why: 'Una señal pinneada no se pierde en el chat',
    next: ['notebook', 'quant', 'main'],
  },
  {
    id: 'notebook',
    family: 'desk',
    icon: BookOpen,
    label: 'Notebook',
    sub: 'Journal + PDF',
    hint: 'J',
    what: 'Journal de trades y reporte PDF',
    now: 'Anota el % y el porqué; exporta el desk',
    why: 'Sin registro no hay mejora — cierre del flujo',
    next: ['main', 'quant', 'data'],
  },
  {
    id: 'explore',
    family: 'desk',
    icon: Compass,
    label: 'Explore',
    sub: 'Mapa del desk',
    hint: 'E',
    what: 'Mapa de familias + movers 24h',
    now: 'Por dónde saltar si te perdiste',
    why: 'Orientación: el desk entero en una pantalla',
    next: ['main', 'bubbles', 'quant'],
  },
  {
    id: 'data',
    family: 'desk',
    icon: Activity,
    label: 'Data',
    sub: 'API Health',
    hint: 'D',
    what: 'LIVE / DELAYED / DOWN por provider + qué módulo usa qué API',
    now: 'Latencia, last tick y reconnect',
    why: 'Los foros odian data delay escondido — aquí se ve',
    next: ['markets', 'main', 'notebook'],
  },
];

export const NAV_SECTIONS = FAMILIES.map((family) => ({
  id: family.id,
  label: family.label,
  items: MODULES.filter((m) => m.family === family.id),
}));

export const HOTKEY_MAP = {
  m: 'main',
  k: 'markets',
  t: 'bubbles',
  q: 'quant',
  f: 'flow',
  h: 'heatmaps',
  a: 'analysis',
  l: 'glossary',
  i: 'intel',
  c: 'chats',
  v: 'stream',
  j: 'notebook',
  n: 'notifications',
  e: 'explore',
  d: 'data',
  g: 'screener',
};

export const HOTKEY_HINT = '⌘K · M F K G N · T H I · Q A L · V C · J E D';

const MODULE_INDEX = Object.fromEntries(MODULES.map((m) => [m.id, m]));
const FAMILY_INDEX = Object.fromEntries(FAMILIES.map((f) => [f.id, f]));

export function moduleOf(sectionId) {
  return MODULE_INDEX[sectionId] || MODULE_INDEX.main;
}

export function familyOf(sectionId) {
  const mod = moduleOf(sectionId);
  return FAMILY_INDEX[mod.family] || FAMILIES[0];
}

export function familyHome(familyId) {
  return FAMILY_INDEX[familyId]?.home || 'main';
}

export function isInFamily(sectionId, familyId) {
  return moduleOf(sectionId).family === familyId;
}

export function nextModules(sectionId) {
  const mod = moduleOf(sectionId);
  return (mod.next || []).map((id) => MODULE_INDEX[id]).filter(Boolean);
}

export const ONBOARD_KEY = 'qnv_onboard_v1';

export function loadOnboardDismissed() {
  try {
    return Boolean(JSON.parse(localStorage.getItem(ONBOARD_KEY) || 'null')?.dismissed);
  } catch {
    return false;
  }
}

export function dismissOnboard() {
  localStorage.setItem(ONBOARD_KEY, JSON.stringify({ dismissed: true, at: Date.now() }));
}
