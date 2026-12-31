import React, { useEffect, useMemo, useState } from 'react';
import styled from 'styled-components';
import {
  ComposedChart, Line, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine,
} from 'recharts';
import { TrendingUp, TrendingDown, Target, Clock3 } from 'lucide-react';
import { useLiveCandles, isLiveSymbol } from '../hooks/useLiveMarket';
import { getLinked, subscribeLink } from '../utils/linkBus';
import { computeIndicatorPack, evaluateTradeSignal } from '../utils/tradeSignals';
import { LoadingCenter, StatusBanner } from './common/LoadState';

const Wrap = styled.div`
  height: 100%;
  overflow-y: auto;
  background: var(--background);
`;

const Head = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 14px;
  background: var(--surface);
  border-bottom: 1px solid var(--border);

  h1 {
    font-size: 14px;
    font-weight: 700;
    display: flex;
    align-items: center;
    gap: 8px;
  }
`;

const SourceBadge = styled.span`
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.4px;
  text-transform: uppercase;
  padding: 3px 8px;
  border-radius: 3px;
  color: ${({ $demo }) => ($demo ? 'var(--warning)' : 'var(--buy)')};
  border: 1px solid currentColor;
`;

const HeroRow = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 10px;
  padding: 14px;
`;

const HeroCard = styled.div`
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 4px;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 6px;

  .k {
    font-size: 10px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.4px;
    color: var(--text-muted);
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .v {
    font-size: 22px;
    font-weight: 700;
    font-family: var(--font-family-mono);
    color: ${({ $tone }) =>
      $tone === 'up' ? 'var(--buy)' : $tone === 'down' ? 'var(--sell)' : 'var(--text)'};
  }

  .sub {
    font-size: 11px;
    color: var(--text-secondary);
  }
`;

const ConfTrack = styled.div`
  height: 6px;
  border-radius: 3px;
  background: var(--surface-light);
  overflow: hidden;
  margin-top: 6px;
  div {
    height: 100%;
    width: ${({ $pct }) => $pct}%;
    background: ${({ $pct }) => ($pct > 70 ? 'var(--buy)' : $pct > 45 ? 'var(--warning)' : 'var(--sell)')};
  }
`;

const ChartPanel = styled.div`
  margin: 0 14px 14px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 4px;
  overflow: hidden;
`;

const ChartHead = styled.div`
  padding: 8px 12px;
  background: var(--panel-header);
  border-bottom: 1px solid var(--border);
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.4px;
  color: var(--text-secondary);
`;

const Note = styled.div`
  padding: 0 14px 20px;
  font-size: 10px;
  color: var(--text-muted);
`;

function buildLiveForecast(candles, signal) {
  if (!candles?.length || candles.length < 20) return null;
  const last = candles[candles.length - 1].y[3];
  const closes = candles.map((c) => c.y[3]);
  const ret = [];
  for (let i = 1; i < closes.length; i++) ret.push((closes[i] - closes[i - 1]) / closes[i - 1]);
  const mean = ret.reduce((a, b) => a + b, 0) / ret.length;
  const variance = ret.reduce((a, b) => a + (b - mean) ** 2, 0) / ret.length;
  const vol = Math.sqrt(variance);

  // Bias drift from signal (explainable, not a black-box claim)
  let drift = mean;
  if (signal?.action === 'COMPRA') drift = Math.max(mean, Math.abs(mean) * 0.15 + 0.0004);
  if (signal?.action === 'VENTA') drift = Math.min(mean, -Math.abs(mean) * 0.15 - 0.0004);
  if (signal?.action === 'ESPERAR') drift = mean * 0.35;

  const horizon = 7;
  const data = [];
  let p = last;
  for (let d = 1; d <= horizon; d++) {
    p = p * (1 + drift);
    const band = p * vol * Math.sqrt(d) * 1.65;
    data.push({
      day: `D+${d}`,
      price: p,
      band: [p - band, p + band],
    });
  }

  const target = data[data.length - 1].price;
  const movePct = ((target - last) / last) * 100;
  return {
    data,
    base: last,
    target,
    movePct,
    avgConf: (signal?.confidence || 40) / 100,
    lowEnd: Math.min(...data.map((d) => d.band[0])),
    highEnd: Math.max(...data.map((d) => d.band[1])),
    horizon,
    action: signal?.action || 'ESPERAR',
    tone: signal?.tone || 'neutral',
    reasons: signal?.reasons || [],
  };
}

export default function PredictionPanel({ activeAsset = 'BTCUSD' }) {
  const live = isLiveSymbol(activeAsset);
  const [tf, setTf] = useState(() => getLinked().interval || '15m');
  useEffect(() => subscribeLink((d) => { if (d?.interval) setTf(d.interval); }), []);
  const { candles, status, retry } = useLiveCandles(live ? activeAsset : null, tf, 120);
  const pack = useMemo(() => (live ? computeIndicatorPack(candles) : null), [live, candles]);
  const signal = useMemo(
    () =>
      evaluateTradeSignal(pack, {
        changePct24h: candles.length
          ? ((candles[candles.length - 1].y[3] - candles[0].y[0]) / candles[0].y[0]) * 100
          : undefined,
      }),
    [pack, candles]
  );

  const model = useMemo(() => (live ? buildLiveForecast(candles, signal) : null), [live, candles, signal]);

  if (!live) {
    return (
      <Wrap>
        <Head>
          <h1>
            <Target size={16} color="var(--primary)" />
            Forecast · {String(activeAsset).toUpperCase()}
          </h1>
          <SourceBadge $demo>Sin tape LIVE</SourceBadge>
        </Head>
        <StatusBanner
          tone="warn"
          message="No hay forecast para este símbolo. El LSTM de petróleo es solo un modelo experimental de investigación y no está conectado aquí — no inventamos una serie DEMO. Abre un par LIVE (BTC, ETH…) para el path de velas + indicadores."
        />
      </Wrap>
    );
  }

  const loading = status === 'connecting' && !candles.length;

  if (loading) {
    return (
      <Wrap>
        <Head>
          <h1>
            <Target size={16} color="var(--primary)" />
            Forecast
          </h1>
        </Head>
        <LoadingCenter message="Building forecast…" />
      </Wrap>
    );
  }

  if (!model) {
    return (
      <Wrap>
        <Head>
          <h1>
            <Target size={16} color="var(--primary)" />
            Forecast
          </h1>
        </Head>
        <StatusBanner tone="error" message="No forecast available" onRetry={retry} />
      </Wrap>
    );
  }

  const up = model.movePct >= 0;
  const confPct = Math.round(model.avgConf * 100);

  return (
    <Wrap>
      <Head>
        <h1>
          <Target size={16} color="var(--primary)" />
          Forecast · {String(activeAsset).toUpperCase()} · {tf} · {model.horizon}d
        </h1>
        <SourceBadge $demo={status !== 'live'}>
          {status === 'live' ? 'Live path · indicators' : status}
        </SourceBadge>
      </Head>

      <HeroRow>
        <HeroCard $tone={model.tone === 'up' ? 'up' : model.tone === 'down' ? 'down' : 'neutral'}>
          <span className="k">
            {up ? <TrendingUp size={12} /> : <TrendingDown size={12} />} Ruta
          </span>
          <span className="v">{up ? 'Arriba' : 'Abajo'}</span>
          <span className="sub">
            {up ? '+' : ''}
            {model.movePct.toFixed(2)}% path to D+{model.horizon}. El veredicto COMPRA/VENTA es el del chart, no esta ruta.
          </span>
        </HeroCard>

        <HeroCard>
          <span className="k">
            <Target size={12} /> Target D+{model.horizon}
          </span>
          <span className="v">${model.target.toFixed(2)}</span>
          <span className="sub">from ${model.base.toFixed(2)}</span>
        </HeroCard>

        <HeroCard>
          <span className="k">Confidence</span>
          <span className="v">{confPct}%</span>
          <ConfTrack $pct={confPct}>
            <div />
          </ConfTrack>
        </HeroCard>

        <HeroCard>
          <span className="k">
            <Clock3 size={12} /> Range
          </span>
          <span className="v" style={{ fontSize: 16 }}>
            ${model.lowEnd.toFixed(2)} — ${model.highEnd.toFixed(2)}
          </span>
          <span className="sub">uncertainty band</span>
        </HeroCard>
      </HeroRow>

      <ChartPanel>
        <ChartHead>Projection cone · price + band</ChartHead>
        <div style={{ height: 300, padding: '12px 8px 4px' }}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={model.data}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(120,123,134,0.12)" />
              <XAxis dataKey="day" tick={{ fontSize: 10, fill: '#A1A4B0' }} stroke="#2A2E39" />
              <YAxis
                domain={['auto', 'auto']}
                tick={{ fontSize: 10, fill: '#A1A4B0' }}
                stroke="#2A2E39"
                tickFormatter={(v) => `$${v.toFixed(1)}`}
              />
              <Tooltip
                contentStyle={{
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                  borderRadius: 4,
                  fontSize: 11,
                }}
                formatter={(value, name) => {
                  if (name === 'band') return [`$${value[0].toFixed(2)} — $${value[1].toFixed(2)}`, 'Range'];
                  return [`$${Number(value).toFixed(2)}`, 'Path'];
                }}
              />
              <ReferenceLine y={model.base} stroke="#A1A4B0" strokeDasharray="4 4" />
              <Area
                dataKey="band"
                stroke="none"
                fill={up ? '#26A69A' : '#EF5350'}
                fillOpacity={0.14}
              />
              <Line
                dataKey="price"
                stroke={up ? '#26A69A' : '#EF5350'}
                strokeWidth={2.5}
                dot={{ r: 3, fill: up ? '#26A69A' : '#EF5350' }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </ChartPanel>

      <Note>
        Path derivado de velas 15m LIVE + sesgo de indicadores. La banda escala con volatilidad realizada — no es garantía de broker.
        {model.reasons?.[0] ? ` · ${model.reasons[0]}` : ''}
      </Note>
    </Wrap>
  );
}
