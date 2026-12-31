import React, { useEffect, useMemo, useRef, useState } from 'react';
import styled from 'styled-components';
import * as d3 from 'd3';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Eye,
  EyeOff,
  Loader2,
  Network,
  TrendingUp,
  X,
  Target,
  Grid3x3,
  MessagesSquare,
  Atom,
  Waves,
  BookOpen,
  Video,
} from 'lucide-react';
import { useNeuralTree } from '../hooks/useNeuralTree';
import { useLiveCandles, isLiveSymbol } from '../hooks/useLiveMarket';
import { computeIndicatorPack, evaluateTradeSignal } from '../utils/tradeSignals';
import { getSubtreeMeta } from '../utils/treeGraph';
import { classifyRegime } from '../utils/marketRegime';
import { runAdvancedPack } from '../utils/advancedIndicators';
import { evaluateConfluence } from '../utils/confluence';
import { publishConfluence, getConfluence, subscribeConfluence } from '../utils/confluenceBus';
import { getLinked, linkSymbol, subscribeLink } from '../utils/linkBus';
import ConfluenceStrip from './Confluence/ConfluenceStrip';
import TreeChartDock from './Tree/TreeChartDock';
import { pinSignal } from '../utils/chatStore';
import { AlertManager } from '../utils/alerts';
import { LoadingCenter, StatusBanner } from './common/LoadState';
import OrganismBanner from './common/OrganismBanner';
import { formatLocalTime } from '../utils/localTime';

const VisualizationContainer = styled.div`
  width: 100%;
  height: 100%;
  min-height: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  background: var(--background);
  position: relative;
`;

const HeaderBar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--border);
  background: var(--surface);
  flex-wrap: wrap;
`;

const TitleBlock = styled.div`
  .kicker {
    font-size: 9px;
    font-weight: 800;
    letter-spacing: 0.8px;
    text-transform: uppercase;
    color: var(--primary);
  }
  h1 {
    margin: 0;
    font-size: 15px;
    font-weight: 700;
  }
  p {
    margin: 2px 0 0;
    font-size: 11px;
    color: var(--text-secondary);
  }
`;

const HeaderRight = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
`;

const SourceChip = styled.span`
  padding: 4px 8px;
  border-radius: 3px;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.3px;
  text-transform: uppercase;
  border: 1px solid currentColor;
  color: ${({ $live }) => ($live ? 'var(--success)' : 'var(--warning)')};
`;

const ClusterBar = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 16px;
  border-bottom: 1px solid var(--border);
  background: var(--surface);
  flex-wrap: wrap;
  font-size: 11px;
`;

const ClusterChip = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 24px;
  padding: 0 10px;
  border-radius: 3px;
  border: 1px solid ${({ $active, $color }) => ($active ? $color : 'var(--border)')};
  background: ${({ $active, $color }) =>
    $active ? `color-mix(in srgb, ${$color} 16%, transparent)` : 'transparent'};
  color: ${({ $active, $color }) => ($active ? $color : 'var(--text-muted)')};
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;

  .dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: ${({ $color }) => $color};
  }
  &:hover { color: var(--text); }
`;

const Stage = styled.div`
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: ${({ $open }) => ($open ? 'minmax(0, 1fr) 280px' : '1fr')};
  position: relative;

  @media (max-width: 900px) {
    grid-template-columns: 1fr;
  }
`;

const SplitRow = styled.div`
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(280px, 38%);

  @media (max-width: 1100px) {
    grid-template-columns: 1fr;
    grid-template-rows: minmax(220px, 1fr) minmax(220px, 40%);
  }
`;

const Canvas = styled.svg`
  width: 100%;
  height: 100%;
  min-height: 0;
  background: radial-gradient(ellipse at 50% 38%, rgba(41, 98, 255, 0.09), transparent 52%),
    radial-gradient(ellipse at 80% 80%, rgba(8, 153, 129, 0.04), transparent 40%),
    var(--background);
  cursor: grab;

  .anomaly-ring {
    animation: pulse-ring 1.8s ease-out infinite;
    transform-box: fill-box;
    transform-origin: center;
  }

  .node-hit {
    cursor: pointer;
    transform-box: fill-box;
    transform-origin: center;
    animation: breath var(--breath-dur, 3200ms) ease-in-out infinite;
  }

  .node-label, .node-bias {
    paint-order: stroke fill;
    stroke: #0B0E11;
    stroke-width: 3px;
    stroke-linejoin: round;
    pointer-events: none;
  }

  /* Synapses with strong correlation carry visible flow */
  .flow-link {
    stroke-dasharray: 6 8;
    animation: flow calc(var(--breath-dur, 3200ms) * 1.4) linear infinite;
  }

  @keyframes breath {
    0%, 100% { transform: scale(1); }
    50% { transform: scale(1.05); }
  }

  @keyframes flow {
    to { stroke-dashoffset: -56; }
  }

  @keyframes pulse-ring {
    0% { opacity: 0.9; }
    70% { opacity: 0.15; }
    100% { opacity: 0.9; }
  }

  @media (prefers-reduced-motion: reduce) {
    .node-hit, .flow-link { animation: none; }
  }
`;

const RegimeBadge = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 26px;
  padding: 0 10px;
  border-radius: 3px;
  border: 1px solid ${({ $color }) => $color};
  color: ${({ $color }) => $color};
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.4px;
  text-transform: uppercase;

  .heart {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: currentColor;
    animation: regime-beat ${({ $pulseMs }) => $pulseMs || 3200}ms ease-in-out infinite;
  }

  @keyframes regime-beat {
    0%, 100% { transform: scale(1); opacity: 1; }
    50% { transform: scale(1.7); opacity: 0.35; }
  }

  @media (prefers-reduced-motion: reduce) {
    .heart { animation: none; }
  }
`;

const Drawer = styled.aside`
  border-left: 1px solid var(--border);
  background: var(--surface);
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;

  @media (max-width: 900px) {
    position: absolute;
    inset: 0;
    z-index: 6;
    border-left: none;
  }
`;

const DrawerHead = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  padding: 12px;
  border-bottom: 1px solid var(--border);
  background: var(--panel-header);

  .title {
    font-size: 13px;
    font-weight: 700;
  }
  .sub {
    font-size: 10px;
    color: var(--text-muted);
    margin-top: 2px;
    font-family: var(--font-family-mono);
  }
`;

const CloseBtn = styled.button`
  background: none;
  border: none;
  color: var(--text-muted);
  cursor: pointer;
  padding: 4px;
  &:hover { color: var(--text); }
`;

const SignalBadge = styled.div`
  margin: 12px;
  padding: 14px;
  border-radius: 6px;
  border: 1px solid
    ${({ $tone }) =>
      $tone === 'up' ? 'var(--buy)' : $tone === 'down' ? 'var(--sell)' : $tone === 'mixed' ? 'var(--warning)' : 'var(--border)'};
  background: ${({ $tone }) =>
    $tone === 'up'
      ? 'color-mix(in srgb, var(--buy) 12%, transparent)'
      : $tone === 'down'
      ? 'color-mix(in srgb, var(--sell) 12%, transparent)'
      : $tone === 'mixed'
      ? 'color-mix(in srgb, var(--warning) 12%, transparent)'
      : 'var(--surface-light)'};

  .action {
    font-size: 22px;
    font-weight: 800;
    letter-spacing: 1px;
    color: ${({ $tone }) =>
      $tone === 'up' ? 'var(--buy)' : $tone === 'down' ? 'var(--sell)' : $tone === 'mixed' ? 'var(--warning)' : 'var(--text)'};
  }
  .meta {
    margin-top: 4px;
    font-size: 11px;
    color: var(--text-secondary);
  }
`;

const ConfTrack = styled.div`
  margin-top: 8px;
  height: 6px;
  border-radius: 3px;
  background: var(--background);
  overflow: hidden;
  div {
    height: 100%;
    width: ${({ $pct }) => $pct}%;
    background: ${({ $tone }) =>
      $tone === 'up' ? 'var(--buy)' : $tone === 'down' ? 'var(--sell)' : 'var(--warning)'};
  }
`;

const StoryBlock = styled.p`
  margin: 0 12px 10px;
  padding: 10px 12px;
  border-left: 3px solid
    ${({ $tone }) =>
      $tone === 'up' ? 'var(--buy)' : $tone === 'down' ? 'var(--sell)' : 'var(--primary)'};
  background: var(--surface-light);
  border-radius: 0 4px 4px 0;
  font-size: 12px;
  line-height: 1.55;
  color: var(--text);
  animation: story-in 420ms ease both;

  @keyframes story-in {
    from { opacity: 0; transform: translateY(6px); }
    to { opacity: 1; transform: translateY(0); }
  }
`;

const Reasons = styled.ul`
  margin: 0 12px 12px;
  padding: 0 0 0 16px;
  font-size: 11px;
  color: var(--text-secondary);
  line-height: 1.5;

  li {
    margin-bottom: 6px;
    animation: reason-in 360ms ease both;
  }

  @keyframes reason-in {
    from { opacity: 0; transform: translateX(-6px); }
    to { opacity: 1; transform: translateX(0); }
  }

  @media (prefers-reduced-motion: reduce) {
    li { animation: none; }
  }
`;

const TradeCta = styled.button`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  margin: 4px 12px 10px;
  height: 30px;
  border: 1px solid var(--primary);
  border-radius: 4px;
  background: color-mix(in srgb, var(--primary) 14%, transparent);
  color: var(--primary);
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;

  &:hover {
    background: var(--primary);
    color: #fff;
  }
`;

const DrawerMeta = styled.div`
  margin-top: auto;
  padding: 10px 12px;
  border-top: 1px solid var(--border);
  font-size: 10px;
  color: var(--text-muted);
  font-family: var(--font-family-mono);
`;

const ControlPanel = styled.div`
  padding: 10px 16px;
  background: var(--surface);
  border-top: 1px solid var(--border);
  display: flex;
  gap: 8px;
  align-items: center;
  flex-wrap: wrap;
  font-size: 12px;
`;

const Button = styled.button`
  padding: 6px 10px;
  background: ${({ $active }) =>
    $active ? 'color-mix(in srgb, var(--primary) 20%, transparent)' : 'var(--surface-light)'};
  border: 1px solid ${({ $active }) => ($active ? 'var(--primary)' : 'var(--border)')};
  color: ${({ $active }) => ($active ? 'var(--primary)' : 'var(--text)')};
  border-radius: 4px;
  cursor: pointer;
  font-size: 11px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 6px;
`;

const InfoBox = styled.div`
  padding: 6px 10px;
  background: var(--surface-light);
  border-left: 3px solid var(--primary);
  border-radius: 4px;
  font-size: 11px;
  color: var(--text-secondary);
  display: inline-flex;
  align-items: center;
  gap: 8px;
  .spin { animation: spin 1s linear infinite; }
  @keyframes spin {
    from { transform: rotate(0deg); }
    to { transform: rotate(360deg); }
  }
`;

const MarketStats = styled.div`
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-left: auto;
`;

const Stat = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 5px 8px;
  border-radius: 4px;
  background: var(--surface-light);
  border: 1px solid var(--border);
  .label {
    color: var(--text-muted);
    font-size: 10px;
    text-transform: uppercase;
  }
  .value {
    font-weight: 600;
    font-size: 12px;
    font-family: var(--font-family-mono);
  }
`;

const ANOMALY_THRESHOLD = 0.85;

/** Story of the Signal — one human sentence that explains the state in 3-5s. */
function storyLine(selected, signal) {
  const name = selected.symbol || selected.label;
  if (signal.insufficient) {
    return `${name} aún no habla: el organismo espera datos live antes de opinar. Nada de señales inventadas.`;
  }
  const firstReason = (signal.reasons?.[0] || '').replace(/\.$/, '');
  const verb =
    signal.action === 'COMPRA'
      ? 'respira alcista'
      : signal.action === 'VENTA'
      ? 'se tensa a la baja'
      : 'está en compás de espera';
  const conviction = signal.mixed
    ? 'con señales mixtas'
    : `con ${signal.confidence}% de convicción`;
  return `${name} ${verb} — ${firstReason ? firstReason.charAt(0).toLowerCase() + firstReason.slice(1) : 'lectura en curso'}. El árbol lo marca ${signal.action} ${conviction}.`;
}

function themeInsight(themeKey, { rsi, changePct } = {}) {
  const reasons = [];
  let action = 'ESPERAR';
  let tone = 'neutral';
  let confidence = 40;

  if (themeKey === 'rsi' && rsi != null && Number.isFinite(rsi)) {
    if (rsi < 30) {
      action = 'COMPRA';
      tone = 'up';
      confidence = 70;
      reasons.push(`RSI Wilder del dock ${rsi.toFixed(1)} en oversold.`);
    } else if (rsi > 70) {
      action = 'VENTA';
      tone = 'down';
      confidence = 70;
      reasons.push(`RSI Wilder del dock ${rsi.toFixed(1)} en overbought.`);
    } else {
      reasons.push(`RSI Wilder del dock ${rsi.toFixed(1)} en rango neutral.`);
    }
  } else if (themeKey === 'atr') {
    reasons.push('Nodo temático de volatilidad — abre un activo live (BTC/ETH) para ATR real.');
    reasons.push('Sin serie OHLC propia: estado insufficient data para ATR puntual.');
  } else if (themeKey === 'corr') {
    reasons.push('Estrés de correlación: enlaces Tree rojo/verde miden co-movimiento.');
    reasons.push('Filtra |r| ≥ 0.8 en la barra inferior para aislar pares fuertes.');
  } else if (themeKey === 'vol') {
    reasons.push('Volume shock se confirma en Indicators / chart con volume spike.');
    if (Number.isFinite(changePct)) {
      reasons.push(`Heat 24h del ancla LIVE: ${changePct >= 0 ? '+' : ''}${changePct.toFixed(2)}%.`);
    }
  } else if (themeKey === 'macd' || themeKey === 'momentum') {
    reasons.push('Tema de momentum: usa un nodo Crypto live para señal MACD/Momentum real.');
  } else {
    reasons.push('Insufficient data para este nodo temático — selecciona un activo live.');
  }

  if (!reasons.length) reasons.push('Insufficient data.');

  return {
    action,
    tone,
    confidence,
    mixed: false,
    insufficient: action === 'ESPERAR' && themeKey !== 'rsi',
    reasons: reasons.slice(0, 5),
    updatedAt: Date.now(),
  };
}

function subtreeAggregateInsight(node, liveStats) {
  const meta = getSubtreeMeta(node.subtree);
  if (!meta) {
    return {
      action: 'ESPERAR',
      tone: 'neutral',
      confidence: 0,
      insufficient: true,
      reasons: ['Insufficient data para este subárbol.'],
      updatedAt: Date.now(),
    };
  }
  const live = meta.assets.filter((a) => a.live && liveStats[a.symbol]);
  if (!live.length) {
    return {
      action: 'ESPERAR',
      tone: 'neutral',
      confidence: 20,
      insufficient: true,
      reasons: [
        `Subárbol ${meta.label}: sin feeds live suficientes.`,
        'Activos demo no generan señales inventadas.',
        'Abre un hijo con tag LIVE para insight COMPRA/VENTA real.',
      ],
      updatedAt: Date.now(),
    };
  }
  const avg = live.reduce((s, a) => s + (liveStats[a.symbol].changePct || 0), 0) / live.length;
  const up = avg > 0.4;
  const down = avg < -0.4;
  return {
    action: up ? 'COMPRA' : down ? 'VENTA' : 'ESPERAR',
    tone: up ? 'up' : down ? 'down' : 'neutral',
    confidence: Math.min(80, Math.round(35 + Math.abs(avg) * 8)),
    insufficient: false,
    reasons: [
      `Sesgo 24h agregado del subárbol ${meta.label}: ${avg >= 0 ? '+' : ''}${avg.toFixed(2)}%.`,
      `${live.length} activos live alimentan este hub.`,
      up
        ? 'Mayoría de hijos en verde → sesgo de COMPRA del cluster.'
        : down
        ? 'Mayoría de hijos en rojo → sesgo de VENTA del cluster.'
        : 'Movimiento agregado débil → ESPERAR confirmación.',
      'Click en un activo hijo para motivos por indicadores (RSI/MACD/EMA).',
    ],
    updatedAt: Date.now(),
  };
}

export default function NeuralTreeVisualization({
  onTradeSymbol,
  onQuantSymbol,
  onSymbolFocus,
  focusSymbol,
  onOpenHeatmap,
  onOpenChats,
  onOpenFlow,
  onAddToNotebook,
  onOpenStream,
}) {
  const onSymbolFocusRef = useRef(onSymbolFocus);
  onSymbolFocusRef.current = onSymbolFocus;
  const svgRef = useRef(null);
  const selectedRef = useRef(null);
  const { nodes, connections, subtrees, loading, error, source, liveStats, retry } =
    useNeuralTree();

  const regime = useMemo(() => classifyRegime(liveStats), [liveStats]);

  const [zoomLevel, setZoomLevel] = useState(1);
  const [showLabels, setShowLabels] = useState(true);
  const [activeSubtree, setActiveSubtree] = useState(null);
  const [showAnomalies, setShowAnomalies] = useState(true);
  const [selected, setSelected] = useState(null);
  const [linked, setLinked] = useState(() => getLinked().symbol);

  selectedRef.current = selected;
  const liveStatsRef = useRef(liveStats);
  liveStatsRef.current = liveStats;

  useEffect(() => subscribeLink(({ symbol }) => setLinked(symbol)), []);

  // Heatmap → Tree link: pre-select the node when arriving with a focus symbol
  useEffect(() => {
    if (!focusSymbol || !nodes?.length) return;
    const node = nodes.find((n) => n.symbol === focusSymbol);
    if (node) {
      setSelected({ ...node });
      if (node.subtree && node.subtree !== 'root') setActiveSubtree(node.subtree);
    }
  }, [focusSymbol, nodes]);

  const insightSymbol =
    selected?.type === 'asset' && selected?.live ? selected.symbol : null;
  const dockSymbol = insightSymbol || (isLiveSymbol(linked) ? linked : 'BTCUSD');
  const [deskTf, setDeskTf] = useState(() => getLinked().interval || '5m');
  useEffect(() => subscribeLink((d) => { if (d?.interval) setDeskTf(d.interval); }), []);
  const { candles, status: candleStatus } = useLiveCandles(dockSymbol, deskTf, 120);
  const dockPack = useMemo(() => computeIndicatorPack(candles), [candles]);

  const liveSignal = useMemo(() => {
    if (!selected) return null;
    if (selected.type === 'subtree' || selected.type === 'root') {
      return subtreeAggregateInsight(selected, liveStats);
    }
    if (selected.type === 'theme' || selected.themeKey) {
      return themeInsight(selected.themeKey, {
        rsi: dockPack?.rsi?.value,
        changePct: liveStats[dockSymbol]?.changePct ?? liveStats.BTCUSD?.changePct,
      });
    }
    if (selected.live) {
      const pack = computeIndicatorPack(candles);
      const classic = evaluateTradeSignal(pack, {
        changePct24h: selected.changePct,
        treeValue: selected.value,
      });
      const adv = runAdvancedPack(candles, ['fibonacci', 'breakout', 'choch', 'fvg', 'sr']);
      const conf = evaluateConfluence(adv, classic, {
        symbol: selected.symbol,
        origin: 'tree',
        interval: deskTf,
        lastPrice: selected.price,
        treeBias: selected.changePct,
      });
      return {
        ...classic,
        action: conf.action,
        tone: conf.tone,
        confidence: conf.confidence,
        mixed: conf.mixed,
        score100: conf.score100,
        invalidation: conf.invalidation,
        reasons: conf.reasons.length ? conf.reasons : classic.reasons,
        symbol: selected.symbol,
        origin: 'tree',
        updatedAt: conf.updatedAt,
      };
    }
    return {
      action: 'ESPERAR',
      tone: 'neutral',
      confidence: 15,
      insufficient: true,
      reasons: [
        `${selected.symbol || selected.label} is DEMO — no live feed.`,
        'No invented prices or fake signals.',
        'Pick a LIVE node for real COMPRA/VENTA.',
      ],
      updatedAt: Date.now(),
    };
  }, [selected, candles, liveStats, dockPack, dockSymbol]);

  useEffect(() => {
    if (liveSignal?.symbol && liveSignal.action && !liveSignal.insufficient) {
      publishConfluence({ ...liveSignal, interval: deskTf });
    }
  }, [liveSignal, deskTf]);

  const [busRev, setBusRev] = useState(0);
  useEffect(() => subscribeConfluence(() => setBusRev((n) => n + 1)), []);
  const viewSignal = useMemo(() => {
    if (!liveSignal?.symbol) return liveSignal;
    const shared = getConfluence(liveSignal.symbol);
    if (!shared?.action) return liveSignal;
    return {
      ...liveSignal,
      ...shared,
      reasons: shared.reasons?.length ? shared.reasons : liveSignal.reasons,
    };
  }, [liveSignal, busRev]);

  // D3 render
  useEffect(() => {
    if (!svgRef.current || !nodes?.length) return;

    const width = svgRef.current.clientWidth || 800;
    const height = svgRef.current.clientHeight || 500;

    d3.select(svgRef.current).selectAll('*').remove();
    const svg = d3.select(svgRef.current);
    const defs = svg.append('defs');
    const glow = defs.append('filter').attr('id', 'qnv-node-glow').attr('x', '-40%').attr('y', '-40%').attr('width', '180%').attr('height', '180%');
    glow.append('feGaussianBlur').attr('stdDeviation', '0.8').attr('result', 'blur');
    const merge = glow.append('feMerge');
    merge.append('feMergeNode').attr('in', 'blur');
    merge.append('feMergeNode').attr('in', 'SourceGraphic');
    const g = svg.append('g');

    const zoom = d3
      .zoom()
      .scaleExtent([0.4, 2.5])
      .on('zoom', (event) => {
        g.attr('transform', event.transform);
        setZoomLevel(event.transform.k);
      });
    svg.call(zoom);

    const nodesCopy = nodes.map((d) => ({
      ...d,
      x: (d.fxNorm || 0.5) * width,
      y: (d.fyNorm || 0.5) * height,
    }));
    const nodeIds = new Set(nodesCopy.map((n) => n.id));
    const connectionsCopy = (connections || [])
      .map((d) => ({ ...d }))
      .filter((d) => nodeIds.has(d.source) && nodeIds.has(d.target));

    // Subtree zone labels
    (subtrees || []).forEach((st) => {
      g.append('text')
        .attr('x', st.fx * width)
        .attr('y', st.fy * height - 48)
        .attr('text-anchor', 'middle')
        .attr('fill', st.color)
        .attr('opacity', 0.22)
        .attr('font-size', 14)
        .attr('font-weight', 700)
        .attr('letter-spacing', 2)
        .text(st.label.toUpperCase());
    });

    const dimmed = (d) => {
      if (!activeSubtree) return false;
      if (d.type === 'root') return false;
      return d.subtree !== activeSubtree;
    };

    const sim = d3
      .forceSimulation(nodesCopy)
      .force(
        'link',
        d3
          .forceLink(connectionsCopy)
          .id((d) => d.id)
          .distance((d) => (String(d.source.id || d.source).startsWith('hub') ? 110 : 70))
          .strength(0.45)
      )
      .force('charge', d3.forceManyBody().strength(-220))
      .force(
        'x',
        d3.forceX((d) => (d.fxNorm || 0.5) * width).strength(0.22)
      )
      .force(
        'y',
        d3.forceY((d) => (d.fyNorm || 0.5) * height).strength(0.22)
      )
      .force(
        'collision',
        d3.forceCollide().radius((d) => (Number(d.size) || 16) + 16)
      );

    const links = g
      .selectAll('line')
      .data(connectionsCopy)
      .enter()
      .append('line')
      .attr('class', (d) => (Math.abs(d.correlation ?? 0) > 0.35 ? 'flow-link' : null))
      .attr('stroke', (d) => {
        const corr = d.correlation ?? 0;
        if (corr > 0.35) return '#26A69A';
        if (corr < -0.35) return '#EF5350';
        return 'rgba(120,123,134,0.45)';
      })
      .attr('stroke-width', (d) => 1.1 + (Number(d.strength) || 0) * 2.4)
      .attr('opacity', 0.72);

    const nodeGroups = g
      .selectAll('g.node-group')
      .data(nodesCopy)
      .enter()
      .append('g')
      .attr('class', 'node-group')
      .attr('opacity', (d) => (dimmed(d) ? 0.12 : 1));

    const radius = (d) => Number(d.size) || 16;
    const biasOf = (d) => {
      const pct = liveStatsRef.current?.[d.symbol]?.changePct;
      if (!d.symbol || !Number.isFinite(pct)) return d.live ? 'NEUTRAL' : '';
      if (pct > 0.15) return 'COMPRA';
      if (pct < -0.15) return 'VENTA';
      return 'NEUTRAL';
    };
    const biasFill = (tag) =>
      tag === 'COMPRA' ? '#26A69A' : tag === 'VENTA' ? '#EF5350' : '#A1A4B0';
    const neighborsOf = (id) => {
      const set = new Set([id]);
      connectionsCopy.forEach((l) => {
        const s = l.source.id || l.source;
        const t = l.target.id || l.target;
        if (s === id) set.add(t);
        if (t === id) set.add(s);
      });
      return set;
    };

    if (showAnomalies) {
      nodeGroups
        .filter((d) => (Number(d.value) || 0) > ANOMALY_THRESHOLD)
        .append('circle')
        .attr('class', 'anomaly-ring')
        .attr('r', (d) => radius(d) + 6)
        .attr('fill', 'none')
        .attr('stroke', '#EF5350')
        .attr('stroke-width', 2)
        .attr('stroke-dasharray', '4 3');
    }

    nodeGroups
      .append('circle')
      .attr('class', 'node-hit')
      .attr('r', radius)
      .attr('fill', (d) => d.color)
      .attr('opacity', 0.92)
      .attr('stroke', 'rgba(255,255,255,0.42)')
      .attr('stroke-width', 1.6)
      .style('animation-delay', (d, i) => `${(i % 9) * -420}ms`)
      .on('mouseover', function (event, d) {
        d3.select(this).transition().duration(140).attr('r', radius(d) * 1.28);
        const near = neighborsOf(d.id);
        links.attr('opacity', (l) => {
          const s = l.source.id || l.source;
          const t = l.target.id || l.target;
          return s === d.id || t === d.id ? 0.95 : 0.14;
        });
        nodeGroups.attr('opacity', (n) => {
          if (dimmed(n)) return 0.1;
          return near.has(n.id) ? 1 : 0.28;
        });
      })
      .on('mouseout', function (event, d) {
        d3.select(this).transition().duration(140).attr('r', radius(d));
        links.attr('opacity', 0.72);
        nodeGroups.attr('opacity', (n) => (dimmed(n) ? 0.12 : 1));
      })
      .on('click', (event, d) => {
        event.stopPropagation();
        nodeGroups.selectAll('circle.node-hit')
          .attr('stroke', 'rgba(255,255,255,0.42)')
          .attr('stroke-width', 1.6)
          .attr('filter', null);
        d3.select(event.currentTarget)
          .attr('stroke', '#fff')
          .attr('stroke-width', 3)
          .attr('filter', 'url(#qnv-node-glow)');
        setSelected({ ...d });
        if (d.symbol) {
          onSymbolFocusRef.current?.(d.symbol);
          linkSymbol(d.symbol, 'tree');
        }
        if (d.type === 'subtree') setActiveSubtree(d.subtree);
      });

    if (showLabels) {
      nodeGroups
        .append('text')
        .attr('class', 'node-label')
        .attr('text-anchor', 'middle')
        .attr('dy', (d) => radius(d) + 13)
        .attr('font-size', 10)
        .attr('font-weight', 600)
        .attr('fill', '#E4E7EC')
        .text((d) => d.shortLabel || d.label);
      nodeGroups
        .append('text')
        .attr('class', 'node-bias')
        .attr('text-anchor', 'middle')
        .attr('dy', (d) => radius(d) + 24)
        .attr('font-size', 8)
        .attr('font-weight', 800)
        .attr('letter-spacing', 0.4)
        .attr('fill', (d) => biasFill(biasOf(d)))
        .text((d) => biasOf(d));
    }

      sim.on('tick', () => {
      links
        .attr('x1', (d) => d.source.x)
        .attr('y1', (d) => d.source.y)
        .attr('x2', (d) => d.target.x)
        .attr('y2', (d) => d.target.y);
      nodeGroups.attr('transform', (d) => `translate(${d.x},${d.y})`);
    });

    svg.on('click', () => {
      /* keep selection — close via drawer button */
    });

    return () => {
      sim.stop();
    };
  }, [nodes, connections, subtrees, showLabels, activeSubtree, showAnomalies]);

  useEffect(() => {
    if (!svgRef.current) return;
    d3.select(svgRef.current)
      .selectAll('g.node-group')
      .select('circle.node-hit')
      .attr('stroke', (d) => (d?.symbol && d.symbol === linked ? '#5B8CFF' : 'rgba(255,255,255,0.42)'))
      .attr('stroke-width', (d) => (d?.symbol && d.symbol === linked ? 3.2 : 1.6));
  }, [linked, nodes, activeSubtree]);

  useEffect(() => {
    if (!svgRef.current) return;
    const stats = liveStats || {};
    d3.select(svgRef.current)
      .selectAll('text.node-bias')
      .attr('fill', (d) => {
        const pct = stats[d.symbol]?.changePct;
        if (!Number.isFinite(pct)) return '#A1A4B0';
        if (pct > 0.15) return '#26A69A';
        if (pct < -0.15) return '#EF5350';
        return '#A1A4B0';
      })
      .text((d) => {
        if (!d.symbol) return '';
        const pct = stats[d.symbol]?.changePct;
        if (!Number.isFinite(pct)) return d.live ? 'NEUTRAL' : '';
        if (pct > 0.15) return 'COMPRA';
        if (pct < -0.15) return 'VENTA';
        return 'NEUTRAL';
      });
  }, [liveStats, nodes, showLabels]);

  const subtreeCounts = useMemo(() => {
    const counts = {};
    (nodes || []).forEach((n) => {
      if (n.subtree && n.subtree !== 'root') counts[n.subtree] = (counts[n.subtree] || 0) + 1;
    });
    return counts;
  }, [nodes]);

  const anomalyCount = useMemo(
    () => (nodes || []).filter((n) => (Number(n.value) || 0) > ANOMALY_THRESHOLD).length,
    [nodes]
  );

  const live = source === 'live';
  const footerStats = liveStats[dockSymbol] || liveStats.BTCUSD;
  const footerRsi = dockPack?.rsi?.value;

  return (
    <VisualizationContainer>
      <HeaderBar>
        <TitleBlock>
          <div className="kicker">Intelligence</div>
          <h1>Neural Tree</h1>
          <p>Tree + Chart + Confluence en la misma vista. Click un nodo LIVE — las velas siguen el símbolo.</p>
        </TitleBlock>
        <HeaderRight>
          <RegimeBadge $color={regime.color} $pulseMs={regime.pulseMs} title={regime.story}>
            <span className="heart" />
            {regime.label}
            {regime.avg != null && (
              <span style={{ fontWeight: 500, textTransform: 'none' }}>
                {regime.avg >= 0 ? '+' : ''}
                {regime.avg.toFixed(2)}%
              </span>
            )}
          </RegimeBadge>
          <SourceChip $live={live && source !== 'structure'}>
            {source === 'live' ? 'Live heat · Binance' : loading ? 'Cargando…' : 'Estructura'}
          </SourceChip>
        </HeaderRight>
      </HeaderBar>

      <OrganismBanner />

      {error && (
        <StatusBanner tone="warn" message={error} onRetry={retry} />
      )}

      <ClusterBar>
        <span style={{ color: 'var(--text-muted)', fontSize: 10, textTransform: 'uppercase' }}>
          Subárboles
        </span>
        <ClusterChip
          $color="#A1A4B0"
          $active={!activeSubtree}
          onClick={() => {
            setActiveSubtree(null);
          }}
        >
          All
        </ClusterChip>
        {(subtrees || []).map((st) => (
          <ClusterChip
            key={st.id}
            $color={st.color}
            $active={activeSubtree === st.id}
            onClick={() => {
              const next = activeSubtree === st.id ? null : st.id;
              setActiveSubtree(next);
              if (next) {
                const hub = nodes.find((n) => n.id === `sub:${st.id}`);
                if (hub) setSelected(hub);
              }
            }}
          >
            <span className="dot" />
            {st.label} · {subtreeCounts[st.id] || 0}
          </ClusterChip>
        ))}
        {anomalyCount > 0 && (
          <ClusterChip $color="#EF5350" $active={showAnomalies} onClick={() => setShowAnomalies((v) => !v)}>
            <AlertTriangle size={11} />
            {anomalyCount} heat
          </ClusterChip>
        )}
        <span style={{ marginLeft: 'auto', display: 'inline-flex', gap: 10, fontSize: 10, color: 'var(--text-muted)' }}>
          <span style={{ color: 'var(--buy)', fontWeight: 700 }}>● COMPRA</span>
          <span style={{ color: 'var(--sell)', fontWeight: 700 }}>● VENTA</span>
          <span>● NEUTRAL</span>
        </span>
      </ClusterBar>

      <SplitRow>
      <Stage $open={Boolean(selected)}>
        {loading && !nodes?.length ? (
          <LoadingCenter message="Cargando Neural Tree…" minH="180px" />
        ) : (
          <Canvas
            ref={svgRef}
            aria-label="Neural Tree subtrees"
            style={{ '--breath-dur': `${regime.pulseMs}ms` }}
          />
        )}

        {selected && viewSignal && (
          <Drawer>
            <DrawerHead>
              <div>
                <div className="title">{selected.label}</div>
                <div className="sub">
                  {selected.symbol || selected.subtree || 'hub'}
                  {selected.live ? ' · LIVE' : selected.type === 'subtree' ? ' · SUBTREE' : ' · DEMO/THEME'}
                </div>
              </div>
              <CloseBtn type="button" onClick={() => setSelected(null)} aria-label="Cerrar">
                <X size={16} />
              </CloseBtn>
            </DrawerHead>

            <SignalBadge $tone={viewSignal.tone}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Target size={16} />
                <span className="action">{viewSignal.action}</span>
              </div>
              <div className="meta">
                {viewSignal.insufficient
                  ? 'Insufficient data'
                  : viewSignal.mixed
                  ? 'Señales mixtas'
                  : `Confianza ${viewSignal.confidence}% · score ${viewSignal.score100 ?? '—'}/100${viewSignal.interval ? ` · ${viewSignal.interval}` : ''}`}
                {insightSymbol && candleStatus === 'connecting' ? ' · calculando…' : ''}
              </div>
              {!viewSignal.insufficient && (
                <ConfTrack $pct={viewSignal.score100 || viewSignal.confidence} $tone={viewSignal.tone}>
                  <div />
                </ConfTrack>
              )}
            </SignalBadge>

            {selected.live && selected.symbol && (
              <ConfluenceStrip
                compact
                symbol={selected.symbol}
                verdict={viewSignal}
                onAddToNotebook={onAddToNotebook}
                onOpenFlow={onOpenFlow}
                lastPrice={selected.price}
              />
            )}

            <StoryBlock $tone={viewSignal.tone} key={`${selected.id}-${viewSignal.action}`}>
              {storyLine(selected, viewSignal)}
            </StoryBlock>

            <div style={{ padding: '0 12px 4px', fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
              Por qué este estado
            </div>
            <Reasons>
              {(viewSignal.reasons || []).map((r, i) => (
                <li key={i} style={{ animationDelay: `${120 + i * 160}ms` }}>{r}</li>
              ))}
            </Reasons>
            {viewSignal.invalidation && (
              <DrawerMeta style={{ color: 'var(--warning)' }}>
                Invalidación: {viewSignal.invalidation}
              </DrawerMeta>
            )}

            {selected.live && selected.symbol && onTradeSymbol && (
              <TradeCta type="button" onClick={() => onTradeSymbol(selected.symbol)}>
                <Target size={13} />
                Operar {selected.symbol} en Market →
              </TradeCta>
            )}
            {selected.live && selected.symbol && onQuantSymbol && (
              <TradeCta type="button" onClick={() => onQuantSymbol(selected.symbol)}>
                <Atom size={13} />
                {selected.symbol} en QUANT →
              </TradeCta>
            )}
            {selected.symbol && onOpenHeatmap && (
              <TradeCta type="button" onClick={() => { linkSymbol(selected.symbol, 'tree'); onOpenHeatmap(); }}>
                <Grid3x3 size={13} />
                Ver en Heatmap →
              </TradeCta>
            )}
            {selected.symbol && onOpenFlow && (
              <TradeCta type="button" onClick={() => onOpenFlow(selected.symbol)}>
                <Waves size={13} />
                Open in FLOW →
              </TradeCta>
            )}
            {selected.symbol && onOpenStream && (
              <TradeCta type="button" onClick={() => onOpenStream({ symbol: selected.symbol })}>
                <Video size={13} />
                Watch related live →
              </TradeCta>
            )}
            {selected.symbol && onAddToNotebook && (
              <TradeCta
                type="button"
                onClick={() =>
                  onAddToNotebook({
                    symbol: selected.symbol,
                    side: viewSignal?.action === 'VENTA' ? 'SELL' : viewSignal?.action === 'COMPRA' ? 'BUY' : undefined,
                    source: 'tree',
                    setup: 'quant',
                    confluences: ['tree'],
                    title: `${selected.symbol} · Tree`,
                    notes: (viewSignal?.reasons || []).slice(0, 3).map((r) => `- ${r}`).join('\n'),
                  })
                }
              >
                <BookOpen size={13} />
                Add to Notebook
              </TradeCta>
            )}
            {selected.symbol && viewSignal && !viewSignal.insufficient && (
              <TradeCta
                type="button"
                onClick={() => {
                  pinSignal({
                    room: 'signals',
                    symbol: selected.symbol,
                    action: viewSignal.action,
                    confidence: viewSignal.confidence,
                    reasons: viewSignal.reasons,
                    origin: 'Neural Tree',
                  });
                  AlertManager.success(`Señal ${selected.symbol} · ${viewSignal.action} anclada en Chats`);
                  onOpenChats?.();
                }}
              >
                <MessagesSquare size={13} />
                Compartir en Chats
              </TradeCta>
            )}

            {selected.price != null && (
              <div style={{ padding: '0 12px', fontSize: 12, fontFamily: 'var(--font-family-mono)' }}>
                Last {Number(selected.price).toLocaleString(undefined, { maximumFractionDigits: selected.price < 10 ? 4 : 2 })}
                {selected.changePct != null && (
                  <span style={{ color: selected.changePct >= 0 ? 'var(--buy)' : 'var(--sell)', marginLeft: 8 }}>
                    {selected.changePct >= 0 ? '+' : ''}
                    {selected.changePct.toFixed(2)}% 24h
                  </span>
                )}
              </div>
            )}

            <DrawerMeta>
              Última actualización:{' '}
              {formatLocalTime(viewSignal.updatedAt || Date.now())}
              {' · '}
              Motivos derivados de indicadores / heat 24h (no noticias inventadas)
            </DrawerMeta>
          </Drawer>
        )}
      </Stage>
      <TreeChartDock
        symbol={dockSymbol}
        candles={candles}
        interval={deskTf}
        status={candleStatus}
        verdict={selected?.live ? viewSignal : null}
        lastPrice={liveStats[dockSymbol]?.price ?? selected?.price}
        onAddToNotebook={onAddToNotebook}
        onOpenFlow={onOpenFlow}
      />
      </SplitRow>

      <ControlPanel>
        <Button onClick={() => setShowLabels((v) => !v)} $active={showLabels}>
          {showLabels ? <EyeOff size={13} /> : <Eye size={13} />}
          Labels
        </Button>
        <InfoBox>
          <Network size={13} />
          <span>
            Zoom {(zoomLevel * 100).toFixed(0)}% · {nodes?.length || 0} nodos · click = insight
          </span>
        </InfoBox>
        {footerStats && (
          <MarketStats>
            <Stat>
              <TrendingUp size={12} />
              <span className="label">{dockSymbol.replace('USD', '')}</span>
              <span className="value">
                ${Number(footerStats.price || 0).toLocaleString(undefined, { maximumFractionDigits: footerStats.price < 10 ? 4 : 2 })}
              </span>
            </Stat>
            <Stat>
              <Activity size={12} />
              <span className="label">RSI</span>
              <span className="value">{footerRsi != null ? Number(footerRsi).toFixed(1) : '—'}</span>
            </Stat>
            <Stat>
              <BarChart3 size={12} />
              <span className="label">Vol</span>
              <span className="value">
                {Number.isFinite(footerStats.volumeQuote)
                  ? `${(footerStats.volumeQuote / 1e6).toFixed(1)}M`
                  : '—'}
              </span>
            </Stat>
          </MarketStats>
        )}
        {loading && nodes?.length > 0 && (
          <InfoBox>
            <Loader2 size={13} className="spin" />
            <span>Actualizando heat…</span>
          </InfoBox>
        )}
      </ControlPanel>
    </VisualizationContainer>
  );
}
