/** Shared toggle state for advanced overlays (Indicators ↔ Market chart). */

export const TOGGLES_KEY = 'qt_adv_toggles';

export const DEFAULT_ENABLED = [
  'fibonacci',
  'breakout',
  'sr',
  'fvg',
  'choch',
  'candlestick',
];

export function loadToggles() {
  try {
    const raw = localStorage.getItem(TOGGLES_KEY);
    if (!raw) return [...DEFAULT_ENABLED];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [...DEFAULT_ENABLED];
  } catch {
    return [...DEFAULT_ENABLED];
  }
}

export function saveToggles(ids) {
  localStorage.setItem(TOGGLES_KEY, JSON.stringify(ids));
  window.dispatchEvent(new CustomEvent('qt:toggles-changed', { detail: ids }));
}
