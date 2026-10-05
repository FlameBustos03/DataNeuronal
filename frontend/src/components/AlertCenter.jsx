import React, { useEffect, useMemo, useRef, useState } from 'react';
import styled from 'styled-components';
import {
  Bell, BellOff, Plus, Trash2, Volume2, VolumeX, Zap, TrendingUp, TrendingDown, CheckCircle2, Activity, GitBranch,
  CandlestickChart, Waves, BookOpen,
} from 'lucide-react';
import { useLiveTickers, fetch24hStats } from '../hooks/useLiveMarket';
import { AlertManager } from '../utils/alerts';
import NotificationManager from '../utils/notificationManager';
import { LIVE_SYMBOLS } from '../utils/universe';
import { useKlinePack } from '../hooks/useKlinePack';
import { lastRsi, calcCHoCH, calcFVG } from '../utils/advancedIndicators';
import { loadAlertRules, saveAlertRules } from '../utils/alertRules';
import { formatLocalTime, formatLocalDateTime } from '../utils/localTime';

const SOUND_KEY = 'nt_alert_sound';

const Wrap = styled.div`
  height: 100%;
  overflow-y: auto;
  background: var(--background);
`;

const Head = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 14px;
  background: var(--surface);
  border-bottom: 1px solid var(--border);
  position: sticky;
  top: 0;
  z-index: 5;
  flex-wrap: wrap;

  h1 {
    font-size: 14px;
    font-weight: 700;
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .hint {
    font-size: 10px;
    color: var(--text-muted);
    font-weight: 500;
  }
`;

const HeadBtn = styled.button`
  height: 26px;
  padding: 0 10px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: 1px solid ${({ $primary }) => ($primary ? 'var(--primary)' : 'var(--border)')};
  border-radius: 3px;
  background: ${({ $primary }) =>
    $primary ? 'color-mix(in srgb, var(--primary) 18%, transparent)' : 'transparent'};
  color: ${({ $primary }) => ($primary ? 'var(--primary)' : 'var(--text-muted)')};
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;

  &:hover { color: var(--text); }
  svg { width: 13px; height: 13px; }
`;

const Layout = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr);
  gap: 12px;
  padding: 14px;

  @media (max-width: 900px) {
    grid-template-columns: 1fr;
  }
`;

const Panel = styled.div`
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 6px;
  overflow: hidden;
`;

const PanelHead = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  background: var(--panel-header);
  border-bottom: 1px solid var(--border);
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.4px;
  color: var(--text-secondary);
`;

const QuickRow = styled.div`
  display: flex;
  gap: 6px;
  padding: 10px 12px;
  flex-wrap: wrap;
  border-bottom: 1px solid var(--border);
`;

const QuickBtn = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 10px;
  border: 1px dashed var(--border);
  border-radius: 3px;
  background: transparent;
  color: var(--text-secondary);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;

  &:hover { border-color: var(--primary); color: var(--primary); }
  svg { width: 12px; height: 12px; }
`;

const Form = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
  gap: 8px;
  padding: 12px;
  border-bottom: 1px solid var(--border);

  label {
    display: block;
    font-size: 9px;
    text-transform: uppercase;
    letter-spacing: 0.4px;
    color: var(--text-muted);
    margin-bottom: 4px;
  }

  select, input {
    width: 100%;
    height: 28px;
    padding: 0 8px;
    background: var(--background);
    border: 1px solid var(--border);
    border-radius: 3px;
    color: var(--text);
    font-size: 12px;
    font-family: var(--font-family-mono);

    &:focus { outline: none; border-color: var(--primary); }
  }
`;

const RuleRow = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-bottom: 1px solid color-mix(in srgb, var(--border) 70%, transparent);
  opacity: ${({ $muted }) => ($muted ? 0.45 : 1)};

  .icon {
    width: 28px;
    height: 28px;
    border-radius: 4px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    background: color-mix(in srgb, ${({ $color }) => $color} 15%, transparent);
    color: ${({ $color }) => $color};

    svg { width: 14px; height: 14px; }
  }

  .body {
    flex: 1;
    min-width: 0;
    cursor: pointer;
    text-align: left;
    background: none;
    border: none;
    color: inherit;
    padding: 0;

    .t {
      font-size: 12px;
      font-weight: 600;
      font-family: var(--font-family-mono);
    }

    .s {
      font-size: 10px;
      color: var(--text-muted);
      margin-top: 2px;
    }
  }
`;

const Prio = styled.span`
  font-size: 9px;
  font-weight: 700;
  text-transform: uppercase;
  padding: 2px 6px;
  border-radius: 2px;
  color: ${({ $p }) => ($p === 'high' ? 'var(--sell)' : $p === 'medium' ? 'var(--warning)' : 'var(--text-muted)')};
  border: 1px solid currentColor;
`;

const StateChip = styled.span`
  font-size: 9px;
  font-weight: 700;
  text-transform: uppercase;
  padding: 2px 6px;
  border-radius: 2px;
  color: ${({ $s }) => ($s === 'triggered' ? 'var(--buy)' : $s === 'muted' ? 'var(--text-muted)' : 'var(--primary)')};
  border: 1px solid currentColor;
`;

const IconBtn = styled.button`
  background: none;
  border: none;
  color: var(--text-muted);
  cursor: pointer;
  padding: 4px;
  display: flex;

  &:hover { color: var(--text); }
  svg { width: 14px; height: 14px; }
`;

const Empty = styled.div`
  padding: 26px;
  text-align: center;
  color: var(--text-muted);
  font-size: 12px;

  svg { width: 30px; height: 30px; opacity: 0.4; margin-bottom: 8px; }
`;

const HistItem = styled.button`
  display: block;
  width: 100%;
  text-align: left;
  padding: 9px 12px;
  border: none;
  background: transparent;
  cursor: pointer;
  border-bottom: 1px solid color-mix(in srgb, var(--border) 70%, transparent);
  border-left: 3px solid ${({ $type }) =>
    $type === 'price-up' ? 'var(--buy)' : $type === 'price-down' ? 'var(--sell)' : 'var(--primary)'};
  color: inherit;

  &:hover { background: var(--surface-light); }

  .t { font-size: 12px; font-weight: 600; }
  .m { font-size: 11px; color: var(--text-secondary); margin-top: 2px; }
  .ts { font-size: 10px; color: var(--text-muted); margin-top: 3px; font-family: var(--font-family-mono); }
`;

// Only expose rules the live evaluator actually fires (no theater)
const RULE_TYPES = {
  price_above: { label: 'Price >', icon: TrendingUp, color: '#26A69A', live: true },
  price_below: { label: 'Price <', icon: TrendingDown, color: '#EF5350', live: true },
  pct_move: { label: '% move 24h ±', icon: Zap, color: '#FF9800', live: true },
  breakout: { label: 'Breakout 24h high', icon: TrendingUp, color: '#26A69A', live: true },
  breakdown: { label: 'Breakdown 24h low', icon: TrendingDown, color: '#EF5350', live: true },
  retest: { label: 'Retest 24h high/low', icon: Activity, color: '#FF9800', live: true },
  rsi_ob: { label: 'RSI ≥ (velas 1h)', icon: Activity, color: '#FF9800', live: true },
  rsi_os: { label: 'RSI ≤ (velas 1h)', icon: Activity, color: '#26A69A', live: true },
  choch: { label: 'CHoCH (velas 1h)', icon: GitBranch, color: '#2962FF', live: true },
  fvg: { label: 'FVG abierto (velas 1h)', icon: Zap, color: '#5B8CFF', live: true },
};

const SYMBOLS = LIVE_SYMBOLS.slice(0, 18);

// Discreet terminal beep via WebAudio (no asset needed)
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
  } catch {}
}

const describeRule = (r) => {
  if (r.type === 'pct_move') return `${r.symbol} ±${r.threshold}% 24h`;
  if (r.type === 'rsi_ob') return `${r.symbol} RSI ≥ ${r.threshold || 70} (1h)`;
  if (r.type === 'rsi_os') return `${r.symbol} RSI ≤ ${r.threshold || 30} (1h)`;
  if (r.type === 'choch') return `${r.symbol} CHoCH on 1h candles`;
  if (r.type === 'fvg') return `${r.symbol} FVG open on 1h candles`;
  if (r.type === 'breakout') return `${r.symbol} breaks 24h high`;
  if (r.type === 'breakdown') return `${r.symbol} breaks 24h low`;
  if (r.type === 'retest') return `${r.symbol} retests 24h high/low (${r.threshold || 0.4}%)`;
  if (r.type === 'price_above') return `${r.symbol} above ${Number(r.threshold).toLocaleString()}`;
  if (r.type === 'price_below') return `${r.symbol} below ${Number(r.threshold).toLocaleString()}`;
  return `${r.symbol} · ${r.type}`;
};

export default function AlertCenter({ onOpenChart, onOpenFlow, onAddToNotebook }) {
  const [rules, setRules] = useState(() =>
    loadAlertRules().filter((r) => RULE_TYPES[r.type])
  );
  const [history, setHistory] = useState([]);
  const [sound, setSound] = useState(() => localStorage.getItem(SOUND_KEY) !== 'off');
  const [form, setForm] = useState({ type: 'price_above', symbol: 'BTCUSD', threshold: '', priority: 'medium' });
  const triggeredRef = useRef(new Set());

  const { tickers, status } = useLiveTickers(SYMBOLS);
  const { candlesBySymbol } = useKlinePack(SYMBOLS, { interval: '1h', limit: 80 });
  const [stats24, setStats24] = useState({});

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const s = await fetch24hStats(SYMBOLS);
        if (!cancelled) setStats24(s);
      } catch { /* keep last */ }
    };
    load();
    const id = setInterval(load, 30000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  useEffect(() => {
    NotificationManager.initAutoCleanup();
    setHistory(NotificationManager.getRecent().reverse());
    if (NotificationManager.requestBrowserPermission) {
      NotificationManager.requestBrowserPermission().then((perm) => {
        if (perm === 'denied') {
          /* toast-only fallback — silent */
        }
      });
    }
  }, []);

  useEffect(() => {
    const sync = () => setRules(loadAlertRules().filter((r) => RULE_TYPES[r.type]));
    window.addEventListener('nt:alerts-changed', sync);
    return () => window.removeEventListener('nt:alerts-changed', sync);
  }, []);

  useEffect(() => saveAlertRules(rules), [rules]);
  useEffect(() => localStorage.setItem(SOUND_KEY, sound ? 'on' : 'off'), [sound]);

  // Live evaluation against Binance stream
  useEffect(() => {
    rules.forEach((rule) => {
      if (rule.muted || rule.state === 'triggered') return;
      if (triggeredRef.current.has(rule.id)) return;
      const t = tickers[rule.symbol];
      if (!t) return;

      const thr = Number(rule.threshold);
      const st = stats24[rule.symbol];
      const pack = candlesBySymbol[rule.symbol];
      let hit = false;
      if (rule.type === 'price_above' && Number.isFinite(thr) && t.price > thr) hit = true;
      if (rule.type === 'price_below' && Number.isFinite(thr) && t.price < thr) hit = true;
      if (rule.type === 'pct_move' && Number.isFinite(thr) && Math.abs(t.changePct) >= thr) hit = true;
      if (rule.type === 'breakout' && st?.high && t.price >= st.high) hit = true;
      if (rule.type === 'breakdown' && st?.low && t.price <= st.low) hit = true;
      if (rule.type === 'retest' && st?.high && st?.low && t.price) {
        const band = (Number.isFinite(thr) && thr > 0 ? thr : 0.4) / 100;
        hit = Math.abs(t.price - st.high) / st.high <= band || Math.abs(t.price - st.low) / st.low <= band;
      }
      if (rule.type === 'rsi_ob') {
        const rsi = lastRsi(pack);
        const bar = Number.isFinite(thr) && thr > 0 ? thr : 70;
        hit = rsi != null && rsi >= bar;
      }
      if (rule.type === 'rsi_os') {
        const rsi = lastRsi(pack);
        const bar = Number.isFinite(thr) && thr > 0 ? thr : 30;
        hit = rsi != null && rsi <= bar;
      }
      if (rule.type === 'choch') {
        hit = Boolean(pack && calcCHoCH(pack)?.event);
      }
      if (rule.type === 'fvg') {
        hit = Boolean(pack && calcFVG(pack)?.gaps?.length);
      }

      if (hit) {
        triggeredRef.current.add(rule.id);
        const up = rule.type !== 'price_below' && (rule.type !== 'pct_move' || t.changePct >= 0);
        const title = `Alert · ${rule.symbol}`;
        const message = `${describeRule(rule)} — last ${t.price.toLocaleString()} (${t.changePct >= 0 ? '+' : ''}${t.changePct.toFixed(2)}%)`;
        AlertManager[rule.priority === 'high' ? 'error' : 'success'](`${title}: ${message}`);
        NotificationManager.add({ type: up ? 'price-up' : 'price-down', title, message, time: formatLocalTime(new Date()) });
        if (NotificationManager.pushBrowser) {
          NotificationManager.pushBrowser(title, message, { tag: `qnv-${rule.id}` });
        }
        if (sound) playBeep();
        setRules((prev) => prev.map((r) => (r.id === rule.id ? { ...r, state: 'triggered' } : r)));
        setHistory(NotificationManager.getRecent().reverse());
      }
    });
  }, [tickers, rules, sound, stats24, candlesBySymbol]);

  const addRule = (partial) => {
    const rule = {
      id: Date.now() + Math.random(),
      state: 'active',
      muted: false,
      created: Date.now(),
      ...partial,
    };
    setRules((prev) => [rule, ...prev]);
    AlertManager.info(`Alert armed: ${describeRule(rule)}`);
  };

  const handleCreate = () => {
    const needsThreshold = ['price_above', 'price_below', 'pct_move', 'rsi_ob', 'rsi_os'].includes(form.type);
    if (needsThreshold && !form.threshold) {
      AlertManager.warning('Set an alert threshold');
      return;
    }
    addRule({ ...form, threshold: Number(form.threshold) || 0 });
  };

  const quickPresets = useMemo(() => {
    const btc = tickers.BTCUSD?.price;
    const eth = tickers.ETHUSD?.price;
    return [
      { label: 'BTC ±2% (24h)', rule: { type: 'pct_move', symbol: 'BTCUSD', threshold: 2, priority: 'high' } },
      btc && {
        label: `BTC > ${Math.round(btc * 1.01).toLocaleString()}`,
        rule: { type: 'price_above', symbol: 'BTCUSD', threshold: Math.round(btc * 1.01), priority: 'medium' },
      },
      btc && {
        label: `BTC < ${Math.round(btc * 0.99).toLocaleString()}`,
        rule: { type: 'price_below', symbol: 'BTCUSD', threshold: Math.round(btc * 0.99), priority: 'medium' },
      },
      eth && { label: 'ETH ±3% (24h)', rule: { type: 'pct_move', symbol: 'ETHUSD', threshold: 3, priority: 'medium' } },
      { label: 'BTC breakout 24h', rule: { type: 'breakout', symbol: 'BTCUSD', threshold: 0, priority: 'high' } },
      { label: 'BTC retest H/L', rule: { type: 'retest', symbol: 'BTCUSD', threshold: 0.4, priority: 'medium' } },
    ].filter(Boolean);
  }, [tickers]);

  const toggleMute = (id) =>
    setRules((prev) => prev.map((r) => (r.id === id ? { ...r, muted: !r.muted } : r)));

  const rearm = (id) => {
    triggeredRef.current.delete(id);
    setRules((prev) => prev.map((r) => (r.id === id ? { ...r, state: 'active' } : r)));
  };

  const removeRule = (id) => setRules((prev) => prev.filter((r) => r.id !== id));

  return (
    <Wrap>
      <Head title="Triggers: precio, % 24h, breakout, RSI/CHoCH/FVG sobre velas 1h — no proxies">
        <h1>
          <Bell size={16} color="var(--primary)" />
          Alert Center
          <StateChip $s={status === 'live' ? 'active' : 'muted'} style={{ marginLeft: 6 }}>
            {status === 'live' ? 'Eval LIVE · Binance only' : status}
          </StateChip>
        </h1>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {onOpenChart && (
            <HeadBtn onClick={() => onOpenChart(form.symbol)} title="Abrir el símbolo del formulario en Chart">
              <CandlestickChart size={13} /> Chart
            </HeadBtn>
          )}
          {onOpenFlow && (
            <HeadBtn onClick={() => onOpenFlow(form.symbol)}>
              <Waves size={13} /> FLOW
            </HeadBtn>
          )}
          {onAddToNotebook && (
            <HeadBtn
              onClick={() =>
                onAddToNotebook({
                  symbol: form.symbol,
                  source: 'alerts',
                  title: `${form.symbol} · alert setup`,
                })
              }
            >
              <BookOpen size={13} /> Notebook
            </HeadBtn>
          )}
          <HeadBtn onClick={() => setSound(!sound)} title="Alert sound">
            {sound ? <Volume2 /> : <VolumeX />}
            {sound ? 'Sound on' : 'Muted'}
          </HeadBtn>
          <HeadBtn
            type="button"
            title="Permiso de notificaciones del navegador (fallback: toast in-app)"
            onClick={async () => {
              const perm = await NotificationManager.requestBrowserPermission();
              if (perm === 'granted') AlertManager.success('Notificaciones del navegador activadas');
              else if (perm === 'denied') AlertManager.warning('Permiso denegado — usaremos toast in-app');
              else if (perm === 'unsupported') AlertManager.warning('Este navegador no soporta Notification API');
              else AlertManager.info('Confirma el diálogo del navegador para activar avisos');
            }}
          >
            <Bell size={13} /> Notificaciones
          </HeadBtn>
          <HeadBtn
            onClick={() => {
              NotificationManager.clearAll();
              setHistory([]);
            }}
          >
            <Trash2 /> Clear history
          </HeadBtn>
        </div>
      </Head>

      <Layout>
        <Panel>
          <PanelHead>
            <span>Rules ({rules.filter((r) => r.state === 'active' && !r.muted).length} armed)</span>
          </PanelHead>

          <QuickRow>
            {quickPresets.map((p) => (
              <QuickBtn key={p.label} onClick={() => addRule(p.rule)}>
                <Zap /> {p.label}
              </QuickBtn>
            ))}
          </QuickRow>

          <Form>
            <div>
              <label>Type</label>
              <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                {Object.entries(RULE_TYPES).map(([k, v]) => (
                  <option key={k} value={k}>{v.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label>Symbol</label>
              <select value={form.symbol} onChange={(e) => setForm({ ...form, symbol: e.target.value })}>
                {SYMBOLS.map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label>{['choch', 'fvg'].includes(form.type) ? 'Threshold (n/a)' : 'Threshold'}</label>
              <input
                type="number"
                placeholder={form.type === 'rsi_ob' ? '70' : form.type === 'rsi_os' ? '30' : 'e.g. 65000 / 2'}
                value={form.threshold}
                disabled={['choch', 'fvg'].includes(form.type)}
                onChange={(e) => setForm({ ...form, threshold: e.target.value })}
              />
            </div>
            <div>
              <label>Priority</label>
              <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
            <div style={{ alignSelf: 'end' }}>
              <HeadBtn $primary onClick={handleCreate} style={{ width: '100%', height: 28, justifyContent: 'center' }}>
                <Plus /> Create alert
              </HeadBtn>
            </div>
          </Form>

          {rules.length === 0 ? (
            <Empty>
              <Bell />
              <div>No alerts. Use a 1-click preset or create a rule.</div>
            </Empty>
          ) : (
            rules.map((rule) => {
              const def = RULE_TYPES[rule.type];
              const Icon = def.icon;
              return (
                <RuleRow key={rule.id} $muted={rule.muted} $color={def.color}>
                  <span className="icon"><Icon /></span>
                  <button
                    type="button"
                    className="body"
                    title="Abrir en Chart"
                    onClick={() => onOpenChart?.(rule.symbol)}
                  >
                    <div className="t">{describeRule(rule)}</div>
                    <div className="s">
                      {def.live ? 'Live eval via Binance WS · click → Chart' : 'Internal monitor · click → Chart'}
                    </div>
                  </button>
                  <Prio $p={rule.priority}>{rule.priority}</Prio>
                  <StateChip $s={rule.muted ? 'muted' : rule.state}>
                    {rule.muted ? 'muted' : rule.state}
                  </StateChip>
                  {rule.state === 'triggered' && (
                    <IconBtn onClick={() => rearm(rule.id)} title="Re-arm">
                      <CheckCircle2 />
                    </IconBtn>
                  )}
                  <IconBtn onClick={() => toggleMute(rule.id)} title={rule.muted ? 'Unmute' : 'Mute'}>
                    {rule.muted ? <Bell /> : <BellOff />}
                  </IconBtn>
                  <IconBtn onClick={() => removeRule(rule.id)} title="Remove">
                    <Trash2 />
                  </IconBtn>
                </RuleRow>
              );
            })
          )}
        </Panel>

        <Panel>
          <PanelHead><span>History (24h)</span></PanelHead>
          {history.length === 0 ? (
            <Empty>
              <Bell />
              <div>No recent triggers.</div>
            </Empty>
          ) : (
            history.map((n) => (
              <HistItem
                key={n.id}
                $type={n.type}
                type="button"
                onClick={() => {
                  const hit = String(n.title || n.message || '').match(/[A-Z]{2,10}(?:USD)?/);
                  if (hit) onOpenChart?.(hit[0].endsWith('USD') ? hit[0] : `${hit[0]}USD`);
                }}
              >
                <div className="t">{n.title}</div>
                <div className="m">{n.message}</div>
                <div className="ts">{formatLocalDateTime(n.timestamp)}</div>
              </HistItem>
            ))
          )}
        </Panel>
      </Layout>
    </Wrap>
  );
}
