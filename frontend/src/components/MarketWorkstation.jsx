import React, { useEffect, useMemo, useState } from 'react';
import styled from 'styled-components';
import WatchlistPanel, { DEFAULT_WATCHLIST } from './Layout/WatchlistPanel';
import TradingPanel from './TradingPanel';
import TraderChart from './Chart/TraderChart';
import ChartAlertMenu from './Chart/ChartAlertMenu';
import { useAlertRules } from '../hooks/useAlertRules';
import { alertPriceLines } from '../utils/alertEngine';
import { useLiveCandles, useLiveTickers, isLiveSymbol } from '../hooks/useLiveMarket';
import { useReferenceQuotes } from '../hooks/useReferenceQuotes';
import { useMultiTimeframe, mtfAlignment } from '../hooks/useMultiTimeframe';
import { computeIndicatorPack, evaluateTradeSignal } from '../utils/tradeSignals';
import { runAdvancedPack } from '../utils/advancedIndicators';
import { evaluateConfluence } from '../utils/confluence';
import { publishConfluence } from '../utils/confluenceBus';
import { linkSymbol } from '../utils/linkBus';
import ConfluenceStrip from './Confluence/ConfluenceStrip';
import { loadToggles } from '../utils/indicatorToggles';
import { overlayLines, overlayMarkers, buildIndicatorSeries } from '../utils/chartView';
import { AlertManager } from '../utils/alerts';
import { loadDeskWatchlist, upsertWatchSymbol, togglePin, removeWatchSymbol, ensureFavoriteEtfs } from '../utils/deskWatchlist';
import { journalSetup, snapshotNotebook, subscribeNotebook } from '../utils/notebookStore';
import { getMarketSession } from '../utils/sessionClock';
import { calcVolumeProfile } from '../utils/volumeProfile';
import { ChartSkeleton, StatusBanner } from './common/LoadState';
import PriceFlash from './common/PriceFlash';
import { Activity, CandlestickChart, Network, Wifi, WifiOff, Target, StickyNote, BookOpen, Waves } from 'lucide-react';
import { formatLocalTime } from '../utils/localTime';
import { formatDeskPrice } from '../utils/formatPrice';

const Shell = styled.div`
  display: grid;
  grid-template-columns: ${({ $focus }) =>
    $focus ? 'minmax(0, 1fr)' : '230px minmax(0, 1fr) 300px'};
  grid-template-rows: ${({ $focus }) => ($focus ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) 148px')};
  height: 100%;
  width: 100%;
  background: var(--background);
  overflow: hidden;

  @media (max-width: 1200px) {
    grid-template-columns: ${({ $focus }) => ($focus ? 'minmax(0, 1fr)' : '210px minmax(0, 1fr)')};
    grid-template-rows: ${({ $focus }) => ($focus ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) 220px auto')};
  }

  @media (max-width: 768px) {
    grid-template-columns: 1fr;
    grid-template-rows: auto auto auto auto;
    height: ${({ $focus }) => ($focus ? '100%' : 'auto')};
    overflow: ${({ $focus }) => ($focus ? 'hidden' : 'auto')};
  }

  @media (max-width: 390px) {
    grid-template-columns: 1fr;
    grid-template-rows: auto minmax(260px, 48vh) auto auto;
  }
`;

const WatchCol = styled.div`
  grid-row: 1 / 3;
  min-height: 0;
  overflow: hidden;
  display: ${({ $focus }) => ($focus ? 'none' : 'block')};

  @media (max-width: 1200px) {
    grid-row: 1 / 2;
  }

  @media (max-width: 768px) {
    grid-row: auto;
    max-height: 300px;
  }

  @media (max-width: 390px) {
    max-height: 200px;
  }
`;

const ChartCol = styled.div`
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  border-right: ${({ $focus }) => ($focus ? 'none' : '1px solid var(--border)')};
  background: var(--surface);

  @media (max-width: 1200px) {
    border-right: none;
  }
`;

const PanelHead = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  min-height: 32px;
  height: auto;
  padding: 4px 10px;
  background: var(--panel-header);
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
  flex-wrap: wrap;
  min-width: 0;
`;

const SymbolMeta = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex-wrap: nowrap;
  overflow: hidden;

  @media (max-width: 390px) {
    flex-wrap: wrap;
    row-gap: 2px;
    .last { font-size: 15px; }
    .chg { font-size: 11px; }
  }

  .sym {
    font-size: 14px;
    font-weight: 700;
    font-family: var(--font-family-mono);
    flex-shrink: 0;
    white-space: nowrap;
  }

  .name {
    font-size: 11px;
    color: var(--text-secondary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    min-width: 0;
  }

  .last {
    font-size: 17px;
    font-weight: 600;
    font-family: var(--font-family-mono);
    color: ${({ $up }) => ($up ? 'var(--buy)' : 'var(--sell)')};
    flex-shrink: 0;
    white-space: nowrap;
    line-height: 1.2;
  }

  .chg {
    font-size: 12px;
    font-weight: 600;
    font-family: var(--font-family-mono);
    color: ${({ $up }) => ($up ? 'var(--buy)' : 'var(--sell)')};
    flex-shrink: 0;
    white-space: nowrap;
    line-height: 1.2;
  }

  .ts { display: none; }
`;

const HeadTools = styled.div`
  display: flex;
  gap: 8px;
  align-items: center;
  flex-shrink: 0;
  flex-wrap: wrap;
  min-width: 0;

  .sess {
    font-size: 10px;
    font-weight: 700;
    white-space: nowrap;
    color: ${({ $open }) => ($open ? 'var(--buy)' : 'var(--warning)')};
  }

  @media (max-width: 390px) {
    width: 100%;
    .sess { display: none; }
  }
`;

const ConnChip = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.3px;
  text-transform: uppercase;
  padding: 3px 7px;
  border-radius: 3px;
  border: 1px solid
    ${({ $tone }) =>
      $tone === 'live'
        ? 'color-mix(in srgb, var(--buy) 45%, transparent)'
        : $tone === 'reconnecting' || $tone === 'delayed'
        ? 'color-mix(in srgb, var(--warning) 45%, transparent)'
        : 'var(--border)'};
  color: ${({ $tone }) =>
    $tone === 'live' ? 'var(--buy)' : $tone === 'reconnecting' || $tone === 'delayed' ? 'var(--warning)' : 'var(--text-muted)'};
  background: ${({ $tone }) =>
    $tone === 'live'
      ? 'color-mix(in srgb, var(--buy) 10%, transparent)'
      : $tone === 'reconnecting' || $tone === 'delayed'
      ? 'color-mix(in srgb, var(--warning) 10%, transparent)'
      : 'transparent'};

  svg { width: 11px; height: 11px; }
`;

const TfBar = styled.div`
  display: flex;
  gap: 2px;
`;

const TfBtn = styled.button`
  height: 24px;
  min-width: 36px;
  padding: 0 6px;
  border: 1px solid ${({ $active }) => ($active ? 'var(--primary)' : 'transparent')};
  border-radius: 3px;
  background: ${({ $active }) =>
    $active ? 'color-mix(in srgb, var(--primary) 16%, transparent)' : 'transparent'};
  color: ${({ $active, $bias }) =>
    $active
      ? 'var(--primary)'
      : $bias === 'bullish'
      ? 'var(--buy)'
      : $bias === 'bearish'
      ? 'var(--sell)'
      : 'var(--text-muted)'};
  font-size: 10px;
  font-weight: 600;
  cursor: pointer;
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  line-height: 1.05;

  em {
    font-style: normal;
    font-size: 8px;
    font-weight: 700;
    font-family: var(--font-family-mono);
    opacity: 0.85;
  }

  &:hover { color: var(--text); }
`;

const StatsLine = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  height: 22px;
  padding: 0 10px;
  border-bottom: 1px solid var(--border);
  font-size: 10px;
  font-family: var(--font-family-mono);
  color: var(--text-muted);
  flex-shrink: 0;
  overflow: hidden;
  white-space: nowrap;
  position: relative;
  z-index: 1;
  background: var(--surface);

  span {
    flex-shrink: 0;
  }

  b {
    color: var(--text);
    font-weight: 600;
  }
`;

const ChartBody = styled.div`
  flex: 1;
  min-height: 0;
  padding: 0;
  position: relative;
`;

const BottomRow = styled.div`
  grid-column: 2 / 3;
  display: ${({ $focus }) => ($focus ? 'none' : 'grid')};
  grid-template-columns: 1fr 1fr;
  border-top: 1px solid var(--border);
  min-height: 0;
  background: var(--surface);

  @media (max-width: 1200px) {
    grid-column: 1 / -1;
  }

  @media (max-width: 768px) {
    grid-template-columns: 1fr;
  }
`;

const MiniPanel = styled.div`
  display: flex;
  flex-direction: column;
  min-width: 0;
  border-right: 1px solid var(--border);

  &:last-child { border-right: none; }
`;

const TreeTeaser = styled.button`
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: 6px;
  padding: 12px 14px;
  border: none;
  background:
    radial-gradient(ellipse at 25% 40%, color-mix(in srgb, var(--primary) 16%, transparent), transparent 55%),
    var(--surface);
  color: var(--text);
  cursor: pointer;
  text-align: left;

  &:hover {
    background:
      radial-gradient(ellipse at 25% 40%, color-mix(in srgb, var(--primary) 24%, transparent), transparent 55%),
      var(--surface-light);
  }

  h3 {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
    font-weight: 700;
  }

  p {
    font-size: 11px;
    color: var(--text-secondary);
    max-width: 340px;
    line-height: 1.4;
  }

  .cta {
    font-size: 11px;
    font-weight: 600;
    color: var(--primary);
  }
`;

const SideCol = styled.div`
  display: ${({ $focus }) => ($focus ? 'none' : 'flex')};
  flex-direction: column;
  min-height: 0;
  overflow: auto;
  background: var(--surface);

  @media (max-width: 1200px) {
    grid-column: 1 / -1;
    max-height: 380px;
  }
`;

const QuoteCard = styled.div`
  padding: 10px 12px 8px;
  border-bottom: 1px solid var(--border);

  .pair {
    font-size: 11px;
    color: var(--text-secondary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .px {
    margin-top: 2px;
    font-size: 26px;
    font-weight: 700;
    font-family: var(--font-family-mono);
    letter-spacing: -0.5px;
    line-height: 1.1;
    color: ${({ $up }) => ($up ? 'var(--buy)' : 'var(--sell)')};
  }
  .chg {
    margin-top: 2px;
    font-size: 12px;
    font-weight: 700;
    font-family: var(--font-family-mono);
    color: ${({ $up }) => ($up ? 'var(--buy)' : 'var(--sell)')};
  }
  .meta {
    margin-top: 6px;
    font-size: 10px;
    color: var(--text-muted);
  }
  .facts {
    margin-top: 8px;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }
  .facts p {
    margin: 0;
    font-size: 10.5px;
    line-height: 1.35;
    color: var(--text-secondary);
  }
`;

const TradeWrap = styled.div`
  border-top: 1px solid var(--border);

  & > div {
    margin: 0 !important;
    max-width: none !important;
    border-radius: 0 !important;
    box-shadow: none !important;
    padding: 10px !important;
    background: transparent !important;
  }
`;

const IndRow = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 7px 10px;
  border-bottom: 1px solid var(--border);
  font-size: 11px;

  .name { color: var(--text-secondary); }

  .val {
    font-family: var(--font-family-mono);
    font-weight: 600;
    color: ${({ $tone }) =>
      $tone === 'up' ? 'var(--buy)' : $tone === 'down' ? 'var(--sell)' : 'var(--text)'};
  }
`;

const AlertArmBtn = styled.button`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  width: calc(100% - 20px);
  margin: 8px 10px;
  height: 28px;
  border: 1px solid var(--border);
  background: var(--background);
  color: var(--text);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  border-radius: 3px;

  svg { width: 12px; height: 12px; }

  &:hover {
    border-color: var(--primary);
    color: var(--primary);
  }

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
`;

const INTERVALS = ['1m', '5m', '1h', '1d', '15m', '4h']; // primary: 1m/5m/1h/1D

function calcRSI(closes, period = 14) {
  if (closes.length < period + 1) return null;
  let gains = 0;
  let losses = 0;
  for (let i = closes.length - period; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    if (d > 0) gains += d;
    else losses -= d;
  }
  if (losses === 0) return 100;
  const rs = gains / losses;
  return 100 - 100 / (1 + rs);
}

function calcEMA(closes, period) {
  if (closes.length < period) return null;
  const k = 2 / (period + 1);
  let ema = closes.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < closes.length; i++) ema = closes[i] * k + ema * (1 - k);
  return ema;
}

const fmt = (n) => (n == null ? '—' : formatDeskPrice(n));

export default function MarketWorkstation({ onOpenTree, onOpenQuant, onOpenFlow, onSymbolFocus, onDeskStatus, initialSymbol, onAddToNotebook, onOpenReplay }) {
  const [watchItems, setWatchItems] = useState(() => ensureFavoriteEtfs());
  const [journalNotes, setJournalNotes] = useState(() => snapshotNotebook().entries.slice(0, 6));
  const initial =
    watchItems.find((w) => w.symbol === initialSymbol) ||
    DEFAULT_WATCHLIST.find((w) => w.symbol === initialSymbol) ||
    watchItems[0];
  const [symbol, setSymbol] = useState(initial);
  const [interval, setInterval_] = useState('1m');
  const [focusChart, setFocusChart] = useState(false);

  useEffect(() => {
    const sync = () => setWatchItems(loadDeskWatchlist());
    window.addEventListener('qnv:watchlist', sync);
    const syncJ = () => setJournalNotes(snapshotNotebook().entries.slice(0, 6));
    const unsubNb = subscribeNotebook(syncJ);
    window.addEventListener('qnv:notebook', syncJ);
    return () => {
      window.removeEventListener('qnv:watchlist', sync);
      unsubNb();
      window.removeEventListener('qnv:notebook', syncJ);
    };
  }, []);

  useEffect(() => {
    if (!initialSymbol || initialSymbol === symbol.symbol) return;
    const next =
      watchItems.find((w) => w.symbol === initialSymbol) ||
      DEFAULT_WATCHLIST.find((w) => w.symbol === initialSymbol);
    if (next) setSymbol(next);
    else setSymbol({ symbol: initialSymbol, name: initialSymbol, price: 0, change: 0 });
  }, [initialSymbol, symbol.symbol, watchItems]);

  const selectSymbol = (item) => {
    setSymbol(item);
    onSymbolFocus?.(item.symbol);
  };

  const { candles, status, lastUpdate, error: chartError, retry: retryChart, feedQuality, loadOlder } = useLiveCandles(
    symbol.symbol,
    interval,
    800
  );
  const watchSymbols = useMemo(() => watchItems.map((w) => w.symbol), [watchItems]);
  const { tickers: liveTickers, status: wlStatus } = useLiveTickers(watchSymbols);
  const { quotes: refQuotes } = useReferenceQuotes(watchSymbols, { limit: 120 });
  const tickers = useMemo(
    () => ({ ...refQuotes, ...liveTickers }),
    [refQuotes, liveTickers]
  );
  const { rows: mtf } = useMultiTimeframe(symbol.symbol);
  const mtfById = useMemo(() => Object.fromEntries((mtf || []).map((r) => [r.id, r])), [mtf]);
  const align = useMemo(() => mtfAlignment(mtf), [mtf]);

  // Analysis window: keep indicators fast even with lazy-loaded history
  const recent = useMemo(() => (candles.length > 320 ? candles.slice(-320) : candles), [candles]);
  const session = useMemo(() => getMarketSession(symbol.symbol, recent), [symbol.symbol, recent]);
  const vp = useMemo(() => calcVolumeProfile(recent), [recent]);

  const closes = useMemo(() => recent.map((c) => c.y[3]), [recent]);
  const liveTicker = tickers[symbol.symbol];

  const pack = useMemo(() => computeIndicatorPack(recent), [recent]);
  const tradeSignal = useMemo(() => {
    const chg =
      liveTicker?.changePct ??
      (recent.length
        ? ((recent[recent.length - 1].y[3] - recent[0].y[0]) / recent[0].y[0]) * 100
        : undefined);
    return evaluateTradeSignal(pack, { changePct24h: chg });
  }, [pack, recent, liveTicker?.changePct]);

  const [overlayIds, setOverlayIds] = useState(() => loadToggles());
  const [showEma, setShowEma] = useState(true);
  const [showBollinger, setShowBollinger] = useState(true);
  useEffect(() => {
    const sync = () => setOverlayIds(loadToggles());
    window.addEventListener('qt:toggles-changed', sync);
    return () => window.removeEventListener('qt:toggles-changed', sync);
  }, []);

  const advPack = useMemo(
    () => (recent.length ? runAdvancedPack(recent, overlayIds) : {}),
    [recent, overlayIds]
  );
  const confluence = useMemo(
    () =>
      evaluateConfluence(advPack, tradeSignal, {
        symbol: symbol.symbol,
        origin: 'chart',
        interval,
        lastPrice: liveTicker?.price,
        volumeSpike: Boolean(vp.spikes?.length),
      }),
    [advPack, tradeSignal, symbol.symbol, interval, liveTicker?.price, vp.spikes?.length]
  );

  useEffect(() => {
    if (symbol?.symbol) linkSymbol(symbol.symbol, 'chart', { interval });
  }, [symbol?.symbol, interval]);

  useEffect(() => {
    if (confluence?.symbol && !confluence.insufficient) publishConfluence(confluence);
  }, [confluence]);
  const alertRules = useAlertRules();
  const priceLines = useMemo(
    () => [...alertPriceLines(alertRules, symbol.symbol), ...overlayLines(advPack)],
    [alertRules, symbol.symbol, advPack]
  );
  const indicatorSeries = useMemo(() => buildIndicatorSeries(candles), [candles]);
  const chartMarkers = useMemo(
    () => overlayMarkers(advPack, tradeSignal, recent),
    [advPack, tradeSignal, recent]
  );

  useEffect(() => {
    onDeskStatus?.({
      signal: confluence?.action || tradeSignal?.action || 'ESPERAR',
      tone: confluence?.tone || tradeSignal?.tone || 'neutral',
      lastTick: lastUpdate,
      feedQuality: feedQuality || status,
    });
  }, [confluence?.action, confluence?.tone, tradeSignal?.action, tradeSignal?.tone, onDeskStatus, lastUpdate, feedQuality, status]);

  const stats = useMemo(() => {
    if (!recent.length) return null;
    const last = recent[recent.length - 1];
    const first = recent[0];
    let high = -Infinity;
    let low = Infinity;
    let vol = 0;
    recent.forEach((c) => {
      if (c.y[1] > high) high = c.y[1];
      if (c.y[2] < low) low = c.y[2];
      vol += c.v || 0;
    });
    return {
      price: last.y[3],
      changePct: ((last.y[3] - first.y[0]) / first.y[0]) * 100,
      high,
      low,
      volume: vol,
      rsi: calcRSI(closes),
      ema9: calcEMA(closes, 9),
      ema21: calcEMA(closes, 21),
    };
  }, [recent, closes]);

  const price = liveTicker?.price ?? stats?.price ?? symbol.price;
  const changePct = liveTicker?.changePct ?? stats?.changePct ?? 0;
  const up = changePct >= 0;

  const tone =
    status === 'live'
      ? 'live'
      : status === 'error'
      ? 'demo'
      : status === 'delayed'
      ? 'delayed'
      : status === 'reconnecting' || status === 'connecting'
      ? 'reconnecting'
      : 'demo';
  const connLabel =
    feedQuality && String(feedQuality).toUpperCase() !== 'CHECKING'
      ? `${String(feedQuality).toUpperCase()}${lastUpdate ? ` · ${formatLocalTime(lastUpdate)}` : ''}`
      : status === 'live'
      ? 'LIVE · real-time'
      : status === 'connecting'
      ? 'Connecting…'
      : status === 'reconnecting'
      ? 'Reconnecting…'
      : status === 'error'
      ? 'Feed error'
      : status === 'delayed'
      ? 'DELAYED · Yahoo'
      : status === 'synthetic'
      ? 'Sin velas'
      : 'No feed';

  const showChartSkeleton = !candles.length && (status === 'connecting' || status === 'reconnecting');

  return (
    <Shell $focus={focusChart}>
      <WatchCol $focus={focusChart}>
        <WatchlistPanel
          items={watchItems}
          activeSymbol={symbol.symbol}
          onSelect={selectSymbol}
          tickers={tickers}
          streamStatus={wlStatus}
          onPin={(sym) => setWatchItems(togglePin(sym))}
          onAdd={(item) => {
            const next = upsertWatchSymbol(item);
            setWatchItems(next);
            selectSymbol(item);
          }}
          onRemove={(sym) => setWatchItems(removeWatchSymbol(sym))}
        />
      </WatchCol>

      <ChartCol $focus={focusChart}>
        <PanelHead>
          <SymbolMeta $up={up}>
            <span
              style={{
                fontSize: 8,
                fontWeight: 800,
                letterSpacing: 0.7,
                textTransform: 'uppercase',
                color: 'var(--primary)',
                flexShrink: 0,
              }}
            >
              Trade
            </span>
            <CandlestickChart size={14} color="var(--primary)" />
            <span className="sym">{symbol.symbol}</span>
            <span className="name">{symbol.name}</span>
            <PriceFlash
              className="last"
              value={price}
              tone={up ? 'up' : 'down'}
              format={(v) => fmt(v)}
              title="Último precio (flash verde/rojo al cambiar)"
            />
            <PriceFlash
              className="chg"
              value={changePct}
              tone={up ? 'up' : 'down'}
              format={(v) => `${Number(v) >= 0 ? '▲ +' : '▼ '}${Number(v).toFixed(2)}%`}
            />
            {lastUpdate && (
              <span className="ts">tick {formatLocalTime(lastUpdate)}</span>
            )}
          </SymbolMeta>
          <HeadTools $open={session.state === 'open'}>
            <span className="sess" title="Mercado vivo ahora">
              {session.label}
            </span>
            <span
              title="Alineación multi-timeframe 1m→D"
              style={{
                fontSize: 9,
                fontWeight: 800,
                letterSpacing: 0.4,
                color:
                  align.tone === 'up' ? 'var(--buy)' : align.tone === 'down' ? 'var(--sell)' : 'var(--warning)',
                whiteSpace: 'nowrap',
              }}
            >
              {align.label}
            </span>
            <TfBar title="Timeframe + sesgo MTF">
              {INTERVALS.map((tf) => {
                const row = mtfById[tf];
                return (
                  <TfBtn
                    key={tf}
                    $active={interval === tf}
                    $bias={row?.bias}
                    onClick={() => setInterval_(tf)}
                    title={row?.chg != null ? `${tf} ${row.chg >= 0 ? '+' : ''}${row.chg.toFixed(2)}%` : tf}
                  >
                    {tf === '1d' ? 'D' : tf}
                    {row?.chg != null && (
                      <em>
                        {row.chg >= 0 ? '+' : ''}
                        {row.chg.toFixed(1)}
                      </em>
                    )}
                  </TfBtn>
                );
              })}
            </TfBar>
            <TfBtn
              $active={showEma}
              onClick={() => setShowEma((v) => !v)}
              title="Overlay EMA 9 / 21"
              type="button"
            >
              EMA
            </TfBtn>
            <TfBtn
              $active={showBollinger}
              onClick={() => setShowBollinger((v) => !v)}
              title="Overlay Bollinger Bands"
              type="button"
            >
              BB
            </TfBtn>
            <ChartAlertMenu symbol={symbol.symbol} lastPrice={price} live={isLiveSymbol(symbol.symbol)} />
            <ConnChip $tone={tone} title="Honestidad de data: LIVE / DELAYED / DEGRADED">
              {tone === 'live' ? <Wifi /> : <WifiOff />}
              {String(feedQuality || connLabel).split(' · ')[0]}
            </ConnChip>
          </HeadTools>
        </PanelHead>

        {(status === 'reconnecting' || status === 'error' || chartError) && (
          <StatusBanner
            tone={status === 'error' ? 'error' : 'warn'}
            message={chartError || (status === 'reconnecting' ? 'Reconnecting market…' : 'Connecting market…')}
            onRetry={status === 'error' ? retryChart : undefined}
          />
        )}
        {status === 'delayed' && (
          <StatusBanner
            tone="warn"
            message={`${symbol.symbol} · velas Yahoo DELAYED. El tape LIVE sigue en Binance.`}
          />
        )}
        {status === 'synthetic' && (
          <StatusBanner
            tone="warn"
            message={`${symbol.symbol} no tiene velas en este desk. No inventamos un chart.`}
          />
        )}

        <StatsLine>
          <span>H <b>{fmt(stats?.high)}</b></span>
          <span>L <b>{fmt(stats?.low)}</b></span>
          {session.high != null && (
            <span>Sess <b>{fmt(session.high)}</b> / <b>{fmt(session.low)}</b></span>
          )}
          <span title={`RSI del chart en ${interval}`}>
            RSI {interval} <b>{stats?.rsi != null ? stats.rsi.toFixed(1) : '—'}</b>
          </span>
          <span>EMA9 <b>{fmt(stats?.ema9)}</b></span>
          <span>EMA21 <b>{fmt(stats?.ema21)}</b></span>
          {vp.spikes?.length > 0 && (
            <span title="Volume spikes">Vol ×{vp.spikes[vp.spikes.length - 1].ratio.toFixed(1)}</span>
          )}
        </StatsLine>

        <ConfluenceStrip
          compact
          symbol={symbol.symbol}
          verdict={confluence}
          lastPrice={price}
          onAddToNotebook={onAddToNotebook}
          onOpenFlow={onOpenFlow}
          onOpenQuant={onOpenQuant}
        />

        <ChartBody>
          {showChartSkeleton ? (
            <ChartSkeleton />
          ) : candles.length ? (
            <TraderChart
              dataKey={`${symbol.symbol}-${interval}`}
              candles={candles}
              interval={interval}
              title={symbol.name || symbol.symbol}
              priceLines={priceLines}
              markers={chartMarkers}
              indicatorSeries={indicatorSeries}
              showEma={showEma}
              showBollinger={showBollinger}
              onNeedOlder={loadOlder}
              focus={focusChart}
              onToggleFocus={() => setFocusChart((v) => !v)}
            />
          ) : (
            <StatusBanner
              tone="error"
              message={chartError || 'No candles — retry live connection'}
              onRetry={retryChart}
            />
          )}
        </ChartBody>
      </ChartCol>

      <SideCol $focus={focusChart}>
        <PanelHead>
          <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)' }}>
            <Activity size={12} style={{ marginRight: 6, verticalAlign: -2 }} />
            {symbol.symbol}
          </span>
        </PanelHead>
        <QuoteCard $up={up}>
          <div className="pair">{symbol.name || symbol.symbol} · {interval === '1d' ? '1D' : interval}</div>
          <div className="px">{fmt(price)}</div>
          <div className="chg">
            {Number(changePct) >= 0 ? '+' : ''}
            {Number(changePct).toFixed(2)}%
          </div>
          <div className="meta">
            {session.label}
            {isLiveSymbol(symbol.symbol) ? ' · Binance' : ' · Yahoo DELAYED'}
          </div>
          <div className="facts">
            {(confluence.reasons || tradeSignal.reasons || []).slice(0, 3).map((r) => (
              <p key={r}>{r}</p>
            ))}
          </div>
        </QuoteCard>
        <div>
          <IndRow
            $tone={
              (confluence.tone || tradeSignal.tone) === 'up'
                ? 'up'
                : (confluence.tone || tradeSignal.tone) === 'down'
                ? 'down'
                : 'neutral'
            }
          >
            <span className="name">
              <Target size={11} style={{ marginRight: 4, verticalAlign: -1 }} />
              Señal
            </span>
            <span className="val">{confluence.action || tradeSignal.action}</span>
          </IndRow>
          <IndRow>
            <span className="name">Confluence</span>
            <span className="val">
              {`${confluence.confidence}%`}
              {confluence.mixed ? ' · mixed' : ''}
            </span>
          </IndRow>
          <IndRow>
            <span className="name">Fuerza</span>
            <span className="val">
              {tradeSignal.insufficient ? '—' : `${tradeSignal.confidence}%`}
              {tradeSignal.mixed ? ' · mixto' : ''}
            </span>
          </IndRow>
          <IndRow $tone={stats?.rsi > 70 ? 'down' : stats?.rsi < 30 ? 'up' : 'neutral'}>
            <span className="name">RSI</span>
            <span className="val">
              {stats?.rsi == null ? '—' : stats.rsi > 70 ? 'Overbought' : stats.rsi < 30 ? 'Oversold' : 'Neutral'}
            </span>
          </IndRow>
          <IndRow $tone={stats?.ema9 > stats?.ema21 ? 'up' : 'down'}>
            <span className="name">EMA 9/21</span>
            <span className="val">{stats?.ema9 == null ? '—' : stats.ema9 > stats.ema21 ? 'Bullish' : 'Bearish'}</span>
          </IndRow>
          <IndRow>
            <span className="name">Feed</span>
            <span className="val">{isLiveSymbol(symbol.symbol) ? 'Binance WS' : 'Yahoo DELAYED'}</span>
          </IndRow>
          {(tradeSignal.reasons || []).slice(0, 2).map((r, i) => (
            <div
              key={i}
              style={{
                padding: '6px 10px',
                fontSize: 10,
                color: 'var(--text-muted)',
                borderBottom: '1px solid var(--border)',
                lineHeight: 1.35,
              }}
            >
              · {r}
            </div>
          ))}
          <AlertArmBtn
            type="button"
            title="Lo que no se registra no se mejora"
            onClick={() => {
              journalSetup({
                symbol: symbol.symbol,
                setup: confluence.action || tradeSignal.action,
                side:
                  confluence.action === 'VENTA' || tradeSignal.action === 'VENTA'
                    ? 'SELL'
                    : confluence.action === 'COMPRA' || tradeSignal.action === 'COMPRA'
                    ? 'BUY'
                    : undefined,
                notes: (confluence.reasons || tradeSignal.reasons || []).slice(0, 2).join(' · '),
                source: 'chart',
                confluences: ['quant'],
              });
              AlertManager.success(`Notebook · ${symbol.symbol} guardado`);
            }}
          >
            <StickyNote />
            Journal this setup
          </AlertArmBtn>
          {onAddToNotebook && (
            <AlertArmBtn
              type="button"
              title="Abre el Notebook con símbolo y side precargados"
              onClick={() =>
                onAddToNotebook({
                  symbol: symbol.symbol,
                  side: confluence.action === 'VENTA' || tradeSignal.action === 'VENTA' ? 'SELL' : confluence.action === 'COMPRA' || tradeSignal.action === 'COMPRA' ? 'BUY' : undefined,
                  setup: 'quant',
                  source: 'chart',
                  notes: (confluence.reasons || tradeSignal.reasons || []).slice(0, 3).join('\n- '),
                  confluences: ['tree', 'quant'].filter(Boolean),
                  title: `${symbol.symbol} · ${confluence.action || tradeSignal.action || 'setup'}`,
                })
              }
            >
              <BookOpen />
              Add to Notebook
            </AlertArmBtn>
          )}
          {onOpenFlow && (
            <AlertArmBtn type="button" onClick={() => onOpenFlow(symbol.symbol)} title="Order flow + paper ticket">
              <Waves />
              Open FLOW
            </AlertArmBtn>
          )}
          {onOpenQuant && (
            <AlertArmBtn type="button" onClick={() => onOpenQuant(symbol.symbol)}>
              <Network />
              Open QUANT
            </AlertArmBtn>
          )}
          {onOpenReplay && (
            <AlertArmBtn type="button" onClick={() => onOpenReplay(symbol.symbol)} title="Replay de velas de esta sesión">
              Replay session
            </AlertArmBtn>
          )}
        </div>
        <TradeWrap>
          <TradingPanel symbol={symbol} lastPrice={price} />
        </TradeWrap>
      </SideCol>

      <BottomRow $focus={focusChart}>
        <MiniPanel>
          <TreeTeaser onClick={() => onOpenTree?.()}>
            <h3>
              <Network size={16} color="var(--primary)" />
              Neural Tree
            </h3>
            <p>
              Subtrees Crypto · Forex · Commodities · Indices · Momentum · Risk. Click a node for
              COMPRA / VENTA insight.
            </p>
            <span className="cta">Open Neural Tree →</span>
          </TreeTeaser>
        </MiniPanel>
        <MiniPanel>
          <PanelHead>
            <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)' }}>
              Session · {symbol.symbol}
            </span>
          </PanelHead>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              padding: '8px 10px',
              gap: 8,
              fontSize: 11,
            }}
          >
            <div>
              <div style={{ color: 'var(--text-muted)', fontSize: 9, textTransform: 'uppercase' }}>Feed</div>
              <div style={{ fontFamily: 'var(--font-family-mono)', fontWeight: 600 }}>
                {isLiveSymbol(symbol.symbol) ? 'Binance WS' : 'Yahoo DELAYED'}
              </div>
            </div>
            <div>
              <div style={{ color: 'var(--text-muted)', fontSize: 9, textTransform: 'uppercase' }}>Last tick</div>
              <div style={{ fontFamily: 'var(--font-family-mono)', fontWeight: 600 }}>
                {lastUpdate ? formatLocalTime(lastUpdate) : '—'}
              </div>
            </div>
            <div>
              <div style={{ color: 'var(--text-muted)', fontSize: 9, textTransform: 'uppercase' }}>Signal</div>
              <div
                style={{
                  fontFamily: 'var(--font-family-mono)',
                  fontWeight: 700,
                  color:
                    tradeSignal.tone === 'up'
                      ? 'var(--buy)'
                      : tradeSignal.tone === 'down'
                      ? 'var(--sell)'
                      : 'var(--text)',
                }}
              >
                {tradeSignal.action}
              </div>
            </div>
          </div>
          <div style={{ padding: '4px 10px 8px', fontSize: 10, borderTop: '1px solid var(--border)' }}>
            <div style={{ color: 'var(--text-muted)', fontSize: 9, textTransform: 'uppercase', marginBottom: 4 }}>
              Journal
            </div>
            {journalNotes.length === 0 && (
              <div style={{ color: 'var(--text-muted)' }}>Journal this setup escribe en el Notebook (un solo diario).</div>
            )}
            {journalNotes.slice(0, 3).map((n) => (
              <div key={n.id} style={{ display: 'flex', gap: 8, padding: '2px 0' }}>
                <span style={{ fontFamily: 'var(--font-family-mono)', fontWeight: 700 }}>{n.symbol}</span>
                <span style={{ color: 'var(--text-secondary)' }}>{n.setup || n.title}</span>
                <span style={{ marginLeft: 'auto', color: 'var(--text-muted)' }}>
                  {formatLocalTime(n.createdAt || n.at)}
                </span>
              </div>
            ))}
          </div>
        </MiniPanel>
      </BottomRow>
    </Shell>
  );
}
