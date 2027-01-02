import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveTickers, fetch24hStats, isLiveSymbol } from './useLiveMarket';
import { useKlinePack } from './useKlinePack';
import { useAlertRules } from './useAlertRules';
import { evaluateRule, describeRule, needsCandles, needsStats } from '../utils/alertEngine';
import { updateAlertRule, loadAlertSound } from '../utils/alertRules';
import { AlertManager } from '../utils/alerts';
import NotificationManager, { pushBrowserNotification } from '../utils/notificationManager';
import { formatLocalTime } from '../utils/localTime';
import { formatDeskPrice } from '../utils/formatPrice';

function playBeep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 880;
    osc.type = 'sine';
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.25);
  } catch {
    /* audio blocked */
  }
}

const uniq = (list) => [...new Set(list)].sort();

/**
 * Evaluates every armed alert against the live Binance tape, whatever screen
 * the trader is on. Only subscribes to the symbols that have armed rules.
 */
export function useAlertEngine({ onTrigger } = {}) {
  const rules = useAlertRules();
  const armed = useMemo(
    () => rules.filter((r) => !r.muted && r.state !== 'triggered' && isLiveSymbol(r.symbol)),
    [rules]
  );

  const tickerSymbols = useMemo(() => uniq(armed.map((r) => r.symbol)), [armed]);
  const statSymbols = useMemo(() => uniq(armed.filter((r) => needsStats(r.type)).map((r) => r.symbol)), [armed]);
  const candleSymbols = useMemo(() => uniq(armed.filter((r) => needsCandles(r.type)).map((r) => r.symbol)), [armed]);
  const statKey = statSymbols.join(',');

  const { tickers } = useLiveTickers(tickerSymbols);
  const { candlesBySymbol } = useKlinePack(candleSymbols, { interval: '1h', limit: 80 });
  const [stats24, setStats24] = useState({});
  const firedRef = useRef(new Set());
  const onTriggerRef = useRef(onTrigger);
  onTriggerRef.current = onTrigger;

  useEffect(() => {
    const list = statKey ? statKey.split(',') : [];
    if (!list.length) return undefined;
    let cancelled = false;
    const load = async () => {
      try {
        const s = await fetch24hStats(list);
        if (!cancelled) setStats24(s);
      } catch {
        /* keep last book */
      }
    };
    load();
    const id = setInterval(load, 30_000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [statKey]);

  useEffect(() => {
    armed.forEach((rule) => {
      const fireKey = `${rule.id}:${rule.armedAt || rule.created || 0}`;
      if (firedRef.current.has(fireKey)) return;
      const ticker = tickers[rule.symbol];
      if (!ticker) return;
      const hit = evaluateRule(rule, {
        ticker,
        stats: stats24[rule.symbol],
        candles: candlesBySymbol[rule.symbol],
      });
      if (!hit) return;

      firedRef.current.add(fireKey);
      updateAlertRule(rule.id, { state: 'triggered', triggeredAt: Date.now() });

      const chg = Number(ticker.changePct) || 0;
      const title = `Alerta · ${rule.symbol}`;
      const message = `${describeRule(rule)} — last ${formatDeskPrice(ticker.price)} (${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%)${rule.message ? ` · ${rule.message}` : ''}`;
      const up = rule.type === 'price_below' || rule.type === 'breakdown' || rule.type === 'rsi_os' ? false : chg >= 0;

      AlertManager[rule.priority === 'high' ? 'error' : 'success'](`${title}: ${message}`);
      NotificationManager.add({ type: up ? 'price-up' : 'price-down', title, message, time: formatLocalTime(new Date()) });
      pushBrowserNotification(title, message, { tag: `qnv-${rule.id}` });
      if (loadAlertSound()) playBeep();
      onTriggerRef.current?.(rule);
    });
  }, [armed, tickers, stats24, candlesBySymbol]);
}
