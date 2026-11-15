/**
 * Shared alert rules (localStorage) — chart alert menu, ConfluenceStrip and the
 * always-on engine in App all read and write here.
 */

export const RULES_KEY = 'nt_alert_rules';
export const SOUND_KEY = 'nt_alert_sound';
export const RULES_EVENT = 'nt:alerts-changed';
const OPEN_MENU_EVENT = 'qnv:open-alert-menu';

let pendingMenuOpen = false;

export function loadAlertRules() {
  try {
    return JSON.parse(localStorage.getItem(RULES_KEY)) || [];
  } catch {
    return [];
  }
}

export function saveAlertRules(rules) {
  localStorage.setItem(RULES_KEY, JSON.stringify(rules));
}

/** Persist and notify every listener (menu, chart lines, engine). */
export function commitAlertRules(rules) {
  saveAlertRules(rules);
  window.dispatchEvent(new CustomEvent(RULES_EVENT));
  return rules;
}

export function subscribeAlertRules(handler) {
  const fn = () => handler(loadAlertRules());
  window.addEventListener(RULES_EVENT, fn);
  window.addEventListener('storage', fn);
  return () => {
    window.removeEventListener(RULES_EVENT, fn);
    window.removeEventListener('storage', fn);
  };
}

export function addAlertRule({ type, symbol, threshold, priority = 'medium', message = '' }) {
  const rule = {
    id: Date.now() + Math.random(),
    type,
    symbol,
    threshold: Number(threshold),
    priority,
    message: String(message || '').slice(0, 140),
    state: 'active',
    muted: false,
    created: Date.now(),
  };
  commitAlertRules([rule, ...loadAlertRules()]);
  return rule;
}

/** Create a live-evaluable alert in 1 click from chart / indicators. */
export function armQuickAlert(partial) {
  return addAlertRule(partial);
}

export function updateAlertRule(id, patch) {
  return commitAlertRules(loadAlertRules().map((r) => (r.id === id ? { ...r, ...patch } : r)));
}

export function removeAlertRule(id) {
  return commitAlertRules(loadAlertRules().filter((r) => r.id !== id));
}

export function loadAlertSound() {
  return localStorage.getItem(SOUND_KEY) !== 'off';
}

export function saveAlertSound(on) {
  localStorage.setItem(SOUND_KEY, on ? 'on' : 'off');
}

/** Ask the chart to open its alert menu (e.g. from the TopBar bell). */
export function requestAlertMenu() {
  pendingMenuOpen = true;
  window.dispatchEvent(new CustomEvent(OPEN_MENU_EVENT));
}

export function consumeAlertMenuRequest() {
  const was = pendingMenuOpen;
  pendingMenuOpen = false;
  return was;
}

export function subscribeAlertMenuRequest(handler) {
  window.addEventListener(OPEN_MENU_EVENT, handler);
  return () => window.removeEventListener(OPEN_MENU_EVENT, handler);
}
