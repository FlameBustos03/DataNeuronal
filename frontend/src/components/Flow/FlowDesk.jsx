import React, { useEffect, useMemo, useState } from 'react';
import styled from 'styled-components';
import { Waves, CandlestickChart, Network, Atom, BookOpen } from 'lucide-react';
import { useOrderFlow } from '../../hooks/useOrderFlow';
import { isLiveSymbol } from '../../hooks/useLiveMarket';
import { useReferenceQuotes } from '../../hooks/useReferenceQuotes';
import { setQuote, snapshot, subscribePaper, cancelOrder, cancelAll, unrealized } from '../../utils/paperEngine';
import { linkSymbol, getLinked, subscribeLink } from '../../utils/linkBus';
import { loadDeskWatchlist } from '../../utils/deskWatchlist';
import { StatusBanner } from '../common/LoadState';
import { Chip, GhostBtn } from '../common/PageShell';
import FlowCanvas from './FlowCanvas';
import FlowTicket from './FlowTicket';
import ConfluenceStrip from '../Confluence/ConfluenceStrip';
import RiskDesk from '../Desk/RiskDesk';
import { useDeskAuth } from '../../context/DeskAuth';
import { formatLocalTime } from '../../utils/localTime';
import { formatDeskPrice } from '../../utils/formatPrice';

const Page = styled.div`
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
  background: var(--background);
`;

const Head = styled.header`
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 32px;
  height: auto;
  padding: 4px 10px;
  background: var(--surface);
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
  min-width: 0;
`;

const Title = styled.div`
  display: flex;
  flex-direction: column;
  gap: 1px;
  flex-shrink: 0;
  .k {
    font-size: 8px;
    font-weight: 800;
    letter-spacing: 0.7px;
    text-transform: uppercase;
    color: var(--primary);
  }
  h1 {
    font-size: 13px;
    font-weight: 800;
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 0;
  }
`;

const Tools = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  overflow-x: auto;
  flex: 1;
  scrollbar-width: none;
  &::-webkit-scrollbar { display: none; }
`;

const ToolBtn = styled(GhostBtn)`
  height: 22px;
  padding: 0 7px;
  font-size: 10px;
  flex-shrink: 0;
`;

const Stage = styled.div`
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 220px;
  grid-template-rows: minmax(0, 1fr) auto;
  grid-template-areas:
    'chart ticket'
    'strip ticket';

  @media (max-width: 720px) {
    grid-template-columns: 1fr;
    grid-template-rows: minmax(0, 1fr) auto auto;
    grid-template-areas:
      'chart'
      'strip'
      'ticket';
  }
`;

const ChartCol = styled.div`
  grid-area: chart;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  border-right: 1px solid var(--border);

  @media (max-width: 720px) {
    border-right: none;
  }
`;

const ChartRow = styled.div`
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: ${({ $rails }) => $rails};
`;

const Rail = styled.div`
  border-left: 1px solid var(--border);
  background: var(--background);
  position: relative;
  overflow: hidden;
`;

const RailLbl = styled.div`
  position: absolute;
  top: 4px;
  left: 0;
  right: 0;
  text-align: center;
  font-size: 8px;
  font-weight: 800;
  letter-spacing: 0.5px;
  color: var(--text-muted);
  z-index: 1;
`;

const Low = styled.div`
  height: 56px;
  border-top: 1px solid var(--border);
  background: var(--background);
  display: ${({ $on }) => ($on ? 'block' : 'none')};
  flex-shrink: 0;
`;

const TicketCol = styled.div`
  grid-area: ticket;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: auto;
  border-left: 1px solid var(--border);
  @media (max-width: 720px) {
    border-left: none;
    border-top: 1px solid var(--border);
    max-height: 42vh;
  }
`;

const Strip = styled.div`
  grid-area: strip;
  border-top: 1px solid var(--border);
  background: var(--surface);
  overflow: auto;
  max-height: 88px;
  min-height: 28px;
`;

const Line = styled.div`
  display: grid;
  grid-template-columns: 52px 1fr 110px 52px 48px;
  gap: 8px;
  align-items: center;
  padding: 3px 10px;
  border-bottom: 1px solid color-mix(in srgb, var(--border) 55%, transparent);
  font-size: 11px;
  font-family: var(--font-family-mono);

  .s { font-weight: 800; color: ${({ $side }) => ($side === 'BUY' ? 'var(--buy)' : $side === 'SELL' ? 'var(--sell)' : 'var(--text-muted)')}; }
  button {
    border: none;
    background: none;
    color: var(--text-muted);
    cursor: pointer;
    font-size: 10px;
    &:hover { color: var(--sell); }
  }
`;

const DomRow = styled.button`
  display: grid;
  grid-template-columns: 1fr 1fr;
  width: 100%;
  border: none;
  background: transparent;
  padding: 1px 4px;
  font-size: 9px;
  font-family: var(--font-family-mono);
  color: ${({ $side }) => ($side === 'ask' ? 'var(--sell)' : 'var(--buy)')};
  cursor: pointer;
  text-align: left;
  &:hover { background: color-mix(in srgb, var(--primary) 10%, transparent); }
`;

function ProfileBars({ profile, last }) {
  const max = Math.max(0.0001, ...profile.map((p) => p.buy + p.sell));
  const minP = profile.length ? Math.min(...profile.map((p) => p.p)) : 0;
  const maxP = profile.length ? Math.max(...profile.map((p) => p.p)) : 1;
  return (
    <Rail>
      <RailLbl>SVP</RailLbl>
      {profile.slice(0, 80).map((p) => {
        const y = maxP === minP ? 50 : ((maxP - p.p) / (maxP - minP)) * 100;
        const w = ((p.buy + p.sell) / max) * 100;
        const buyShare = (p.buy / Math.max(p.buy + p.sell, 1e-9)) * 100;
        return (
          <div
            key={p.p}
            title={`${p.p}  buy ${p.buy.toFixed(3)} / sell ${p.sell.toFixed(3)}`}
            style={{
              position: 'absolute',
              left: 0,
              width: `${Math.max(8, w)}%`,
              height: 3,
              top: `calc(${y}% + 14px)`,
              background: `linear-gradient(90deg, #26A69A ${buyShare}%, #EF5350 ${buyShare}%)`,
              opacity: Number.isFinite(last) && Math.abs(p.p - last) / last < 0.0008 ? 1 : 0.75,
            }}
          />
        );
      })}
    </Rail>
  );
}

function DomLite({ book, onPick }) {
  const asks = [...(book.asks || [])].slice(0, 12).reverse();
  const bids = [...(book.bids || [])].slice(0, 12);
  return (
    <Rail>
      <RailLbl>DOM</RailLbl>
      <div style={{ paddingTop: 16, overflow: 'hidden', height: '100%' }}>
        {asks.map(([p, q]) => (
          <DomRow key={`a${p}`} type="button" $side="ask" onClick={() => onPick(p)}>
            <span>{q}</span>
            <span>{p}</span>
          </DomRow>
        ))}
        <div style={{ height: 1, background: '#2962FF', margin: '3px 0' }} />
        {bids.map(([p, q]) => (
          <DomRow key={`b${p}`} type="button" $side="bid" onClick={() => onPick(p)}>
            <span>{q}</span>
            <span>{p}</span>
          </DomRow>
        ))}
      </div>
    </Rail>
  );
}

function CvdPane({ deltas, on }) {
  if (!on || !deltas.length) return null;
  const min = Math.min(...deltas.map((d) => d.cvd));
  const max = Math.max(...deltas.map((d) => d.cvd));
  const span = Math.max(1e-9, max - min);
  const w = 600;
  const h = 56;
  const pts = deltas
    .map((d, i) => {
      const x = (i / Math.max(1, deltas.length - 1)) * w;
      const y = h - 8 - ((d.cvd - min) / span) * (h - 16);
      return `${x},${y}`;
    })
    .join(' ');
  const last = deltas[deltas.length - 1];
  return (
    <Low $on>
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" width="100%" height="100%">
        <polyline fill="none" stroke="var(--sell)" strokeWidth="1.4" points={pts} />
        <text x="8" y="14" fill="var(--text-secondary)" fontSize="10" fontFamily="IBM Plex Mono, monospace">
          CVD {last ? last.cvd.toFixed(3) : '—'}
        </text>
      </svg>
    </Low>
  );
}

export default function FlowDesk({
  symbol: initialSymbol = 'BTCUSD',
  preloadSide,
  onOpenChart,
  onOpenTree,
  onOpenQuant,
  onAddToNotebook,
}) {
  const { isGuest } = useDeskAuth();
  const [symbol, setSymbol] = useState(initialSymbol);
  const [sideHint, setSideHint] = useState(preloadSide || null);
  const [pickPx, setPickPx] = useState(null);
  const [hl, setHl] = useState(null);
  const [layers, setLayers] = useState({ heat: true, bubbles: true, profile: true, delta: true, dom: true });
  const [paper, setPaper] = useState(() => snapshot());
  const watch = useMemo(() => loadDeskWatchlist().map((w) => w.symbol).filter(isLiveSymbol).slice(0, 8), []);

  const flow = useOrderFlow(symbol);
  const live = isLiveSymbol(symbol);
  const { quotes: delayedQuotes } = useReferenceQuotes(live ? [] : [symbol], { limit: 1 });
  const delayedLast = Number(delayedQuotes[symbol]?.price);
  const last = live ? flow.last : (Number.isFinite(delayedLast) ? delayedLast : null);

  useEffect(() => {
    if (initialSymbol) setSymbol(initialSymbol);
  }, [initialSymbol]);

  useEffect(() => subscribePaper(setPaper), []);

  useEffect(
    () =>
      subscribeLink(({ symbol: next, source, side }) => {
        if (next && source !== 'flow') setSymbol(next);
        if (side === 'BUY' || side === 'SELL') setSideHint(side);
      }),
    []
  );

  useEffect(() => {
    const linked = getLinked();
    if (linked.symbol) setSymbol(linked.symbol);
    if (linked.side === 'BUY' || linked.side === 'SELL') setSideHint(linked.side);
  }, []);

  useEffect(() => {
    if (live && Number.isFinite(flow.last)) {
      setQuote(symbol, { last: flow.last, bid: flow.bid, ask: flow.ask });
    } else if (!live && Number.isFinite(delayedLast)) {
      setQuote(symbol, { last: delayedLast, bid: delayedLast, ask: delayedLast });
    }
  }, [symbol, live, flow.last, flow.bid, flow.ask, delayedLast]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      if (e.key === 'b' || e.key === 'B') {
        e.preventDefault();
        setSideHint('BUY');
      }
      if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        setSideHint('SELL');
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        cancelAll(symbol);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [symbol]);

  const pickSymbol = (s) => {
    setSymbol(s);
    linkSymbol(s, 'flow');
  };

  const pos = paper.positions[symbol];
  const working = paper.working.filter((o) => o.symbol === symbol);
  const fills = paper.fills.filter((f) => f.symbol === symbol).slice(0, 8);
  const uPnl = unrealized(symbol);
  const uPct = pos && pos.avg > 0 ? (uPnl / (pos.avg * pos.qty)) * 100 : 0;

  return (
    <Page>
      <Head>
        <Title>
          <div className="k">Trade · Order flow</div>
          <h1>
            <Waves size={14} color="var(--primary)" />
            FLOW · {symbol}
          </h1>
        </Title>
        <Tools>
          <Chip $tone={live ? 'up' : 'muted'}>{live ? flow.quality || 'LIVE L2' : 'NO L2'}</Chip>
          <Chip $tone="warn" title="Paper engine local — no hay broker live">PAPER</Chip>
          {Number.isFinite(last) && (
            <Chip $tone="primary" title={live ? 'Last LIVE Binance' : 'Last Yahoo DELAYED'}>
              {formatDeskPrice(last)}
              {!live ? ' DLY' : ''}
            </Chip>
          )}
          {watch.slice(0, 5).map((s) => (
            <ToolBtn key={s} type="button" $active={symbol === s} onClick={() => pickSymbol(s)}>
              {s.replace('USD', '')}
            </ToolBtn>
          ))}
          <ToolBtn type="button" $active={layers.heat} onClick={() => setLayers((l) => ({ ...l, heat: !l.heat }))}>
            Heat
          </ToolBtn>
          <ToolBtn type="button" $active={layers.bubbles} onClick={() => setLayers((l) => ({ ...l, bubbles: !l.bubbles }))}>
            Bubbles
          </ToolBtn>
          <ToolBtn type="button" $active={layers.profile} onClick={() => setLayers((l) => ({ ...l, profile: !l.profile }))}>
            Profile
          </ToolBtn>
          <ToolBtn type="button" $active={layers.delta} onClick={() => setLayers((l) => ({ ...l, delta: !l.delta }))}>
            Delta
          </ToolBtn>
          <ToolBtn type="button" $active={layers.dom} onClick={() => setLayers((l) => ({ ...l, dom: !l.dom }))}>
            DOM
          </ToolBtn>
          {onOpenChart && (
            <ToolBtn type="button" onClick={() => onOpenChart(symbol)}>
              <CandlestickChart /> Chart
            </ToolBtn>
          )}
          {onOpenTree && (
            <ToolBtn type="button" onClick={() => onOpenTree(symbol)}>
              <Network /> Tree
            </ToolBtn>
          )}
          {onOpenQuant && (
            <ToolBtn type="button" onClick={() => onOpenQuant(symbol)}>
              <Atom /> Quant
            </ToolBtn>
          )}
          {onAddToNotebook && (
            <ToolBtn
              type="button"
              onClick={() =>
                onAddToNotebook({
                  symbol,
                  side: sideHint === 'SELL' || sideHint === 'BUY' ? sideHint : undefined,
                  source: 'flow',
                  confluences: ['flow'],
                  title: `${symbol} · FLOW`,
                })
              }
            >
              <BookOpen /> Note
            </ToolBtn>
          )}
        </Tools>
      </Head>

      <ConfluenceStrip
        compact
        symbol={symbol}
        onAddToNotebook={onAddToNotebook}
        onOpenFlow={undefined}
        lastPrice={last}
      />

      {(flow.status === 'error' || flow.status === 'reconnecting' || flow.status === 'nol2') && (
        <StatusBanner
          tone={flow.status === 'error' ? 'error' : 'warn'}
          message={flow.error || 'Feed FLOW intermitente'}
          onRetry={flow.status === 'error' ? flow.retry : undefined}
        />
      )}

      <Stage>
        <ChartCol>
          <ChartRow
            $rails={[
              'minmax(0, 1fr)',
              layers.profile ? '44px' : null,
              layers.dom ? '78px' : null,
            ]
              .filter(Boolean)
              .join(' ')}
          >
            <FlowCanvas
              columns={flow.columns}
              trades={flow.trades}
              last={flow.last}
              bid={flow.bid}
              ask={flow.ask}
              working={working}
              highlightPrice={hl}
              showHeat={layers.heat}
              showBubbles={layers.bubbles}
              onPickPrice={(p) => setPickPx(p)}
            />
            {layers.profile && <ProfileBars profile={flow.profile} last={flow.last} />}
            {layers.dom && (
              <DomLite
                book={flow.book}
                onPick={(p) => {
                  setPickPx(p);
                  setHl(p);
                }}
              />
            )}
          </ChartRow>
          <CvdPane deltas={flow.deltas} on={layers.delta} />
        </ChartCol>

        <TicketCol>
          <FlowTicket
            symbol={symbol}
            last={last}
            bid={live ? flow.bid : last}
            ask={live ? flow.ask : last}
            preloadSide={sideHint}
            preloadPrice={pickPx}
            onAddToNotebook={onAddToNotebook}
            isGuest={isGuest}
          />
          <RiskDesk
            compact
            isGuest={isGuest}
            entry={last}
            symbol={symbol}
            onAddToNotebook={onAddToNotebook}
          />
        </TicketCol>

        <Strip>
          <Line $side={pos?.side}>
            <span className="s">{pos ? pos.side : 'FLAT'}</span>
            <span>
              {pos
                ? `${pos.qty} @ ${formatDeskPrice(pos.avg)} · mark ${Number.isFinite(last) ? formatDeskPrice(last) : '—'}`
                : 'Sin posición paper'}
            </span>
            <span style={{ color: uPnl >= 0 ? 'var(--buy)' : 'var(--sell)' }}>
              {pos ? `${uPnl >= 0 ? '+' : ''}${uPnl.toFixed(2)} (${uPct >= 0 ? '+' : ''}${uPct.toFixed(2)}%)` : `${working.length} working`}
            </span>
            <span>{working.length} wrk</span>
            <span>{fills.length} fills</span>
          </Line>
          {working.map((o) => (
            <Line key={o.id} $side={o.side}>
              <span className="s">{o.side}</span>
              <span>
                {o.type} {o.qty} @ {o.limitPrice || o.stopPrice}
              </span>
              <span>{o.status}</span>
              <button type="button" onClick={() => setHl(o.limitPrice || o.stopPrice)}>
                ver
              </button>
              <button type="button" onClick={() => cancelOrder(o.id)}>
                cancel
              </button>
            </Line>
          ))}
          {fills.map((f) => (
            <Line key={f.id} $side={f.side}>
              <span className="s">{f.side}</span>
              <span>
                {f.qty} @ {Number(f.price).toFixed(f.price >= 10 ? 2 : 4)} · {f.reason}
              </span>
              <span>{formatLocalTime(f.at)}</span>
              <span>{f.pnl ? f.pnl.toFixed(2) : ''}</span>
              <span />
            </Line>
          ))}
        </Strip>
      </Stage>
    </Page>
  );
}
