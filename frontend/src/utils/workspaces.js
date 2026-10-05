/**
 * Saved desk layouts. Guest = sessionStorage (this tab). Account = localStorage.
 */

const KEY = 'qnv_workspaces';
const GUEST_KEY = 'qnv_workspaces_guest';

export const WORKSPACE_PRESETS = [
  {
    id: 'scalping',
    label: 'Scalping',
    section: 'flow',
    hint: 'FLOW + DOM + paper (mismo libro que Chart)',
  },
  {
    id: 'swing',
    label: 'Swing',
    section: 'analysis',
    analysisTab: 'confluence',
    intelTab: 'catalysts',
    hint: 'Chart + Analysis + Intel',
  },
  {
    id: 'research',
    label: 'Research',
    section: 'bubbles',
    hint: 'Tree | Chart | Confluence',
  },
];

function store(isGuest) {
  if (typeof window === 'undefined') return null;
  return isGuest ? window.sessionStorage : window.localStorage;
}

function keyFor(isGuest) {
  return isGuest ? GUEST_KEY : KEY;
}

export function defaultWorkspace() {
  return { id: 'scalping', ...WORKSPACE_PRESETS[0], symbol: 'BTCUSD', at: 0 };
}

export function loadWorkspaces(isGuest = false) {
  try {
    const raw = store(isGuest)?.getItem(keyFor(isGuest));
    if (!raw) return { active: 'scalping', custom: null };
    const parsed = JSON.parse(raw);
    return {
      active: parsed.active || 'scalping',
      custom: parsed.custom || null,
    };
  } catch {
    return { active: 'scalping', custom: null };
  }
}

export function saveWorkspaces(state, isGuest = false) {
  store(isGuest)?.setItem(keyFor(isGuest), JSON.stringify(state));
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('qnv:workspaces', { detail: state }));
  }
  return state;
}

export function snapshotWorkspace({ section, analysisTab, intelTab, symbol }) {
  return {
    id: 'custom',
    label: 'Custom',
    section,
    analysisTab,
    intelTab,
    symbol,
    at: Date.now(),
  };
}

export function resolveWorkspace(id, saved) {
  if (id === 'custom' && saved?.custom) return saved.custom;
  return WORKSPACE_PRESETS.find((p) => p.id === id) || WORKSPACE_PRESETS[0];
}

export function resetWorkspaces(isGuest = false) {
  return saveWorkspaces({ active: 'scalping', custom: null }, isGuest);
}
