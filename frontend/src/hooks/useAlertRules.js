import { useEffect, useState } from 'react';
import { loadAlertRules, subscribeAlertRules } from '../utils/alertRules';
import { isKnownRule } from '../utils/alertEngine';

export function useAlertRules() {
  const [rules, setRules] = useState(() => loadAlertRules().filter(isKnownRule));
  useEffect(() => subscribeAlertRules((next) => setRules(next.filter(isKnownRule))), []);
  return rules;
}
