import React, { useEffect, useMemo, useState } from 'react';
import styled from 'styled-components';
import {
  Activity,
  LineChart,
  Layers,
  Target,
  ShieldAlert,
  Clock,
  Scan,
  BarChart3,
  CandlestickChart,
  Waves,
  Atom,
  BookOpen,
  Play,
  Grid3x3,
  FlaskConical,
} from 'lucide-react';
import IndicatorsPanel from '../Indicators/IndicatorsPanel';
import PredictionPanel from '../PredictionPanel';
import BacktestPanel from '../Quant/BacktestPanel';
import { StructurePanel, ConfluencePanel, VolatilityPanel, SessionPanel, PatternPanel } from './panels';
import SessionReplay from './SessionReplay';
import CorrelationPanel from './CorrelationPanel';
import { useLiveCandles, isLiveSymbol } from '../../hooks/useLiveMarket';
import { useMarketStats } from '../../hooks/useMarketStats';
import { linkSymbol, getLinked, subscribeLink } from '../../utils/linkBus';
import { loadDeskWatchlist } from '../../utils/deskWatchlist';
import { getConfluence } from '../../utils/confluenceBus';
import { StatusBanner, LoadingCenter } from '../common/LoadState';
import { Page, PageHead, SubNav, SubTab, Body, Chip, GhostBtn, Empty } from '../common/PageShell';

const TABS = [
  { id: 'forecast', label: 'Forecast', icon: LineChart, blurb: 'Escenarios de dirección y confianza' },
  { id: 'indicators', label: 'Indicators', icon: Activity, blurb: 'Panel visual de indicadores' },
  { id: 'structure', label: 'Market Structure', icon: Layers, blurb: 'HH/HL, CHoCH, BOS y swings' },
  { id: 'confluence', label: 'Confluence Desk', icon: Target, blurb: 'Veredicto con razones' },
  { id: 'backtest', label: 'Backtest', icon: FlaskConical, blurb: 'Walk-forward con costos, slippage y buy & hold' },
  { id: 'volatility', label: 'Volatility & Risk', icon: ShieldAlert, blurb: 'ATR, régimen, drawdown' },
  { id: 'session', label: 'Session Analytics', icon: Clock, blurb: 'Rango, VWAP y volumen' },
  { id: 'patterns', label: 'Pattern Scanner', icon: Scan, blurb: 'Breakout, FVG, velas, armónicos' },
  { id: 'replay', label: 'Session Replay', icon: Play, blurb: 'Reproduce velas de esta sesión' },
  { id: 'rotation', label: 'Corr / Rotation', icon: Grid3x3, blurb: 'Co-move 24h y sectores → Tree' },
];

const INTERVALS = ['5m', '15m', '1h', '4h', '1d'];

const Bar = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 16px;
  background: var(--surface);
  border-bottom: 1px solid var(--border);
  overflow-x: auto;
  flex-shrink: 0;

  .lbl {
    font-size: 9px;
    font-weight: 700;
    letter-spacing: 0.7px;
    text-transform: uppercase;
    color: var(--text-muted);
    white-space: nowrap;
  }
  &::-webkit-scrollbar { height: 0; }
`;

const Frame = styled.div`
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
`;

/** Forecast/Indicators own their scroll; embedded ones keep page furniture. */
const Embed = styled.div`
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
`;

export default function AnalysisWorkspace({
  initialSymbol = 'BTCUSD',
  initialTab = 'forecast',
  onOpenChart,
  onOpenFlow,
  onOpenQuant,
  onAddToNotebook,
  onOpenTree,
}) {
  const [tab, setTab] = useState(initialTab);
  const [symbol, setSymbol] = useState(initialSymbol);
  const [interval, setIntervalId] = useState('15m');
  const [watch] = useState(() => loadDeskWatchlist());
  const { stats } = useMarketStats();

  useEffect(() => {
    if (initialSymbol) setSymbol(initialSymbol);
  }, [initialSymbol]);

  useEffect(() => {
    if (TABS.some((t) => t.id === initialTab)) setTab(initialTab);
  }, [initialTab]);

  useEffect(
    () =>
      subscribeLink(({ symbol: next, source, interval: nextTf }) => {
        if (next && source !== 'analysis') setSymbol(next);
        if (nextTf) setIntervalId(nextTf);
      }),
    []
  );

  useEffect(() => {
    const linked = getLinked().symbol;
    if (linked && linked !== symbol) setSymbol(linked);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const needsCandles = !['forecast', 'indicators', 'rotation', 'backtest'].includes(tab);
  const live = isLiveSymbol(symbol);
  const { candles, status, error, retry } = useLiveCandles(
    needsCandles && live ? symbol : null,
    interval,
    300
  );

  const active = useMemo(() => TABS.find((t) => t.id === tab) || TABS[0], [tab]);

  const symbolOptions = useMemo(() => {
    const list = watch.map((w) => w.symbol).filter(isLiveSymbol);
    return list.length ? list.slice(0, 8) : ['BTCUSD', 'ETHUSD', 'SOLUSD'];
  }, [watch]);

  const pickSymbol = (s) => {
    setSymbol(s);
    linkSymbol(s, 'analysis');
  };

  const renderTab = () => {
    if (tab === 'forecast') {
      return (
        <Embed>
          <PredictionPanel activeAsset={symbol} />
        </Embed>
      );
    }
    if (tab === 'indicators') {
      return (
        <Embed>
          <IndicatorsPanel initialSymbol={symbol} />
        </Embed>
      );
    }
    if (tab === 'rotation') {
      return (
        <Body>
          <CorrelationPanel stats={stats} onPickSymbol={pickSymbol} onOpenTree={onOpenTree} />
        </Body>
      );
    }
    if (tab === 'backtest') {
      return (
        <Body>
          <BacktestPanel symbol={symbol} />
        </Body>
      );
    }

    if (!live) {
      return (
        <Body>
          <Empty $minH="260px">
            <strong>{symbol} no tiene feed live en este build</strong>
            Los cálculos de estructura, volatilidad y patrones necesitan velas reales. Elige un
            símbolo con badge LIVE para no analizar datos inventados.
          </Empty>
        </Body>
      );
    }

    if (!candles.length) {
      return status === 'error' ? (
        <Body>
          <Empty $minH="240px">
            <strong>Sin velas para {symbol}</strong>
            {error || 'El feed no respondió.'}
            <GhostBtn type="button" onClick={retry} style={{ marginTop: 8 }}>
              Reintentar
            </GhostBtn>
          </Empty>
        </Body>
      ) : (
        <LoadingCenter message={`Cargando ${symbol} · ${interval}…`} minH="280px" />
      );
    }

    return (
      <Body>
        {tab === 'structure' && <StructurePanel candles={candles} symbol={symbol} />}
        {tab === 'confluence' && <ConfluencePanel candles={candles} symbol={symbol} />}
        {tab === 'volatility' && <VolatilityPanel candles={candles} symbol={symbol} />}
        {tab === 'session' && <SessionPanel candles={candles} symbol={symbol} />}
        {tab === 'patterns' && <PatternPanel candles={candles} symbol={symbol} />}
        {tab === 'replay' && (
          <SessionReplay
            candles={candles}
            symbol={symbol}
            confluence={getConfluence(symbol)}
            onAddToNotebook={onAddToNotebook}
          />
        )}
      </Body>
    );
  };

  return (
    <Page>
      <PageHead
        icon={BarChart3}
        kicker="Analyze"
        title={`Analysis · ${active.label}`}
        subtitle={`${active.blurb}. Qué importa: el veredicto de esta mesa sobre ${symbol}. MTF y confluencia viven aquí en tabs — no un muro de indicadores.`}
      >
        <Chip $tone={live ? 'up' : 'muted'}>{live ? 'LIVE' : 'REFERENCE'}</Chip>
        {needsCandles && (
          <Chip $tone={status === 'live' ? 'up' : status === 'error' ? 'down' : 'warn'}>
            {candles.length} velas
          </Chip>
        )}
        {onOpenChart && (
          <GhostBtn type="button" onClick={() => onOpenChart(symbol)}>
            <CandlestickChart /> Chart
          </GhostBtn>
        )}
        {onOpenFlow && (
          <GhostBtn type="button" onClick={() => onOpenFlow(symbol)}>
            <Waves /> FLOW
          </GhostBtn>
        )}
        {onOpenQuant && (
          <GhostBtn type="button" onClick={() => onOpenQuant(symbol)}>
            <Atom /> QUANT
          </GhostBtn>
        )}
        {onAddToNotebook && (
          <GhostBtn
            type="button"
            onClick={() =>
              onAddToNotebook({
                symbol,
                source: 'analysis',
                setup: active.label,
                title: `${symbol} · Analysis · ${active.label}`,
              })
            }
          >
            <BookOpen /> Notebook
          </GhostBtn>
        )}
      </PageHead>

      <SubNav>
        {TABS.map((t) => {
          const Icon = t.icon;
          return (
            <SubTab key={t.id} type="button" $active={tab === t.id} onClick={() => setTab(t.id)} title={t.blurb}>
              <Icon />
              {t.label}
            </SubTab>
          );
        })}
      </SubNav>

      <Bar>
        <span className="lbl">Símbolo</span>
        {symbolOptions.map((s) => (
          <GhostBtn key={s} type="button" $active={symbol === s} onClick={() => pickSymbol(s)}>
            {s}
          </GhostBtn>
        ))}
        {needsCandles && (
          <>
            <span style={{ marginLeft: 'auto' }} />
            <span className="lbl">Timeframe</span>
            {INTERVALS.map((tf) => (
              <GhostBtn key={tf} type="button" $active={interval === tf} onClick={() => setIntervalId(tf)}>
                {tf}
              </GhostBtn>
            ))}
          </>
        )}
      </Bar>

      {needsCandles && status === 'reconnecting' && (
        <StatusBanner tone="warn" message={error || 'Reconectando feed de velas…'} />
      )}

      <Frame>{renderTab()}</Frame>
    </Page>
  );
}
