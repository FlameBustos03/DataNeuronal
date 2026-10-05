/**
 * Shared paper alert rules (localStorage) — used by AlertCenter + 1-click from chart.
 */

export const RULES_KEY = 'nt_alert_rules';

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

/** Create a live-evaluable alert in 1 click from chart / indicators. */
export function armQuickAlert({ type, symbol, threshold, priority = 'medium' }) {
  const rule = {
    id: Date.now() + Math.random(),
    type,
    symbol,
    threshold: Number(threshold),
    priority,
    state: 'active',
    muted: false,
    created: Date.now(),
  };
  const next = [rule, ...loadAlertRules()];
  saveAlertRules(next);
  window.dispatchEvent(new CustomEvent('nt:alerts-changed'));
  return rule;
}
