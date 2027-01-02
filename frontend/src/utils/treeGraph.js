import { getAsset } from './universe';

export const SUBTREES = [
  {
    id: 'crypto',
    label: 'Crypto',
    color: '#F0B90B',
    fx: 0.22,
    fy: 0.32,
    kind: 'asset',
    assets: [
      { symbol: 'BTCUSD', name: 'Bitcoin', live: true },
      { symbol: 'ETHUSD', name: 'Ethereum', live: true },
      { symbol: 'SOLUSD', name: 'Solana', live: true },
      { symbol: 'BNBUSD', name: 'BNB', live: true },
      { symbol: 'XRPUSD', name: 'XRP', live: true },
      { symbol: 'AVAXUSD', name: 'Avalanche', live: true },
      { symbol: 'LINKUSD', name: 'Chainlink', live: true },
      { symbol: 'DOGEUSD', name: 'Dogecoin', live: true },
    ],
  },
  {
    id: 'alts',
    label: 'Alts',
    color: '#26A69A',
    fx: 0.08,
    fy: 0.55,
    kind: 'asset',
    assets: [
      { symbol: 'ADAUSD', name: 'Cardano', live: true },
      { symbol: 'SUIUSD', name: 'Sui', live: true },
      { symbol: 'APTUSD', name: 'Aptos', live: true },
      { symbol: 'ARBUSD', name: 'Arbitrum', live: true },
      { symbol: 'NEARUSD', name: 'NEAR', live: true },
      { symbol: 'INJUSD', name: 'Injective', live: true },
      { symbol: 'FETUSD', name: 'Fetch.ai', live: true },
      { symbol: 'RENDER', name: 'Render', live: true },
    ],
  },
  {
    id: 'forex',
    label: 'Forex',
    color: '#2962FF',
    fx: 0.78,
    fy: 0.32,
    kind: 'asset',
    assets: [
      { symbol: 'EURUSD', name: 'Euro / USD' },
      { symbol: 'GBPUSD', name: 'Pound / USD' },
      { symbol: 'AUDUSD', name: 'AUD / USD' },
      { symbol: 'USDJPY', name: 'USD / Yen' },
      { symbol: 'USDMXN', name: 'USD / Peso' },
    ],
  },
  {
    id: 'commodities',
    label: 'Commodities',
    color: '#FF9800',
    fx: 0.22,
    fy: 0.72,
    kind: 'asset',
    assets: [
      { symbol: 'XAUUSD', name: 'Gold (PAXG)', live: true },
      { symbol: 'XAGUSD', name: 'Silver', live: false },
      { symbol: 'WTI', name: 'Crude Oil', live: false },
      { symbol: 'NATGAS', name: 'Nat Gas', live: false },
    ],
  },
  {
    id: 'etfs',
    label: 'ETFs',
    color: '#26A69A',
    fx: 0.62,
    fy: 0.22,
    kind: 'asset',
    assets: [
      { symbol: 'SPY', name: 'S&P 500 ETF' },
      { symbol: 'QQQ', name: 'Nasdaq 100 ETF' },
      { symbol: 'IWM', name: 'Russell 2000 ETF' },
      { symbol: 'TLT', name: '20Y Treasury' },
      { symbol: 'GLD', name: 'Gold Trust' },
      { symbol: 'SMH', name: 'Semiconductors' },
      { symbol: 'IBIT', name: 'Bitcoin Trust' },
      { symbol: 'EEM', name: 'Emerging Mkts' },
    ],
  },
  {
    id: 'indices',
    label: 'Índices',
    color: '#9C27B0',
    fx: 0.78,
    fy: 0.72,
    kind: 'asset',
    assets: [
      { symbol: 'DXY', name: 'US Dollar Index', live: false },
      { symbol: 'SPX', name: 'S&P 500', live: false },
      { symbol: 'NDX', name: 'Nasdaq 100', live: false },
    ],
  },
  {
    id: 'momentum',
    label: 'Momentum',
    color: '#26A69A',
    fx: 0.5,
    fy: 0.18,
    kind: 'theme',
    assets: [
      { symbol: 'THEME:RSI', name: 'RSI Regime', themeKey: 'rsi' },
      { symbol: 'THEME:MACD', name: 'MACD Bias', themeKey: 'macd' },
      { symbol: 'THEME:MOM', name: 'Price Momentum', themeKey: 'momentum' },
    ],
  },
  {
    id: 'risk',
    label: 'Riesgo',
    color: '#EF5350',
    fx: 0.5,
    fy: 0.85,
    kind: 'theme',
    assets: [
      { symbol: 'THEME:ATR', name: 'Volatility / ATR', themeKey: 'atr' },
      { symbol: 'THEME:CORR', name: 'Correlation Stress', themeKey: 'corr' },
      { symbol: 'THEME:VOL', name: 'Volume Shock', themeKey: 'vol' },
    ],
  },
];

const heatFromChange = (chg) => {
  if (chg == null || Number.isNaN(chg)) return 0.45;
  // Map -8%..+8% → 0..1
  return Math.max(0.05, Math.min(0.98, 0.5 + chg / 16));
};

/**
 * Build nodes + connections for D3 force layout.
 * @param {Record<string, { changePct?: number, price?: number }>} liveStats
 */
export function buildSubtreeGraph(liveStats = {}) {
  const nodes = [];
  const connections = [];

  nodes.push({
    id: 'hub',
    label: 'Market Hub',
    type: 'root',
    subtree: 'root',
    size: 36,
    color: '#EF5350',
    value: 0.7,
    fxNorm: 0.5,
    fyNorm: 0.5,
    kind: 'hub',
  });

  SUBTREES.forEach((st) => {
    const subId = `sub:${st.id}`;
    // Aggregate heat from children live stats
    const liveChildren = st.assets.filter((a) => a.live && liveStats[a.symbol]);
    const avgChg = liveChildren.length
      ? liveChildren.reduce((s, a) => s + (liveStats[a.symbol].changePct || 0), 0) / liveChildren.length
      : null;

    nodes.push({
      id: subId,
      label: st.label,
      type: 'subtree',
      subtree: st.id,
      size: 28,
      color: st.color,
      value: heatFromChange(avgChg),
      fxNorm: st.fx,
      fyNorm: st.fy,
      kind: st.kind,
      changePct: avgChg,
      liveCount: liveChildren.length,
    });

    connections.push({
      source: 'hub',
      target: subId,
      strength: 0.85,
      correlation: avgChg == null ? 0.2 : Math.max(-1, Math.min(1, avgChg / 5)),
      type: 'primary',
    });

    st.assets.forEach((asset, i) => {
      const id = `asset:${st.id}:${asset.symbol}`;
      const stats = liveStats[asset.symbol];
      const chg = stats?.changePct;
      const angle = ((i / Math.max(st.assets.length, 1)) * 2 - 1) * 0.08;
      nodes.push({
        id,
        label: asset.name,
        shortLabel: asset.symbol.replace('THEME:', ''),
        symbol: asset.symbol,
        type: st.kind === 'theme' ? 'theme' : 'asset',
        subtree: st.id,
        size: 16,
        color: st.color,
        value: heatFromChange(chg),
        fxNorm: st.fx + angle,
        fyNorm: st.fy + (i % 2 === 0 ? 0.06 : -0.06),
        kind: st.kind,
        live: Boolean(getAsset(asset.symbol)?.live || asset.live),
        themeKey: asset.themeKey || null,
        price: stats?.price ?? null,
        changePct: chg ?? null,
      });

      connections.push({
        source: subId,
        target: id,
        strength: 0.55 + (Math.abs(chg || 0) / 20),
        correlation: chg == null ? 0.1 : Math.max(-1, Math.min(1, chg / 6)),
        type: Math.abs(chg || 0) > 2 ? 'strong' : 'secondary',
      });
    });
  });

  // Light cross-links between crypto ↔ forex hubs (risk-on / risk-off narrative)
  connections.push({
    source: 'sub:crypto',
    target: 'sub:alts',
    strength: 0.35,
    correlation: 0.55,
    type: 'secondary',
  });
  connections.push({
    source: 'sub:crypto',
    target: 'sub:forex',
    strength: 0.25,
    correlation: -0.35,
    type: 'secondary',
  });
  connections.push({
    source: 'sub:etfs',
    target: 'sub:indices',
    strength: 0.3,
    correlation: 0.7,
    type: 'secondary',
  });
  connections.push({
    source: 'sub:momentum',
    target: 'sub:risk',
    strength: 0.3,
    correlation: -0.2,
    type: 'secondary',
  });

  return { nodes, connections, subtrees: SUBTREES };
}

export function getSubtreeMeta(subtreeId) {
  return SUBTREES.find((s) => s.id === subtreeId) || null;
}

export function subtreeAggregateInsight(node, liveStats) {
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
