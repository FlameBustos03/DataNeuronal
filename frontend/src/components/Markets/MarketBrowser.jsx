import React, { useEffect, useMemo, useRef, useState } from 'react';
import styled, { keyframes } from 'styled-components';
import {
  Search,
  Globe,
  Star,
  CandlestickChart,
  Network,
  Atom,
  Grid3x3,
  X,
  Waves,
  Video,
} from 'lucide-react';
import { useMarketStats } from '../../hooks/useMarketStats';
import { useFinnhubAvailable } from '../../utils/providers';
import { useReferenceQuotes } from '../../hooks/useReferenceQuotes';
import { useIndicativeQuotes } from '../../hooks/useIndicativeQuotes';
import {
  ASSET_CLASSES,
  THEMES,
  ETF_BUCKETS,
  searchUniverse,
  countsByClass,
  countsByEtfBucket,
} from '../../utils/universe';
import { loadDeskWatchlist, upsertWatchSymbol, removeWatchSymbol, ensureFavoriteEtfs } from '../../utils/deskWatchlist';
import { linkSymbol, getLinked, subscribeLink } from '../../utils/linkBus';
import { AlertManager } from '../../utils/alerts';
import { StatusBanner } from '../common/LoadState';
import {
  Page,
  PageHead,
  Body,
  Chip,
  GhostBtn,
  Empty,
  Note,
  fmtPrice,
  fmtPct,
} from '../common/PageShell';

const Controls = styled.div`
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 9px 16px;
  background: var(--panel-header);
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
`;

const Row = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  overflow-x: auto;

  .lbl {
    font-size: 9px;
    font-weight: 700;
    letter-spacing: 0.7px;
    text-transform: uppercase;
    color: var(--text-muted);
    white-space: nowrap;
    margin-right: 2px;
  }
  &::-webkit-scrollbar { height: 0; }
`;

const SearchBox = styled.div`
  position: relative;
  flex: 1;
  min-width: 180px;
  max-width: 380px;

  svg.i {
    position: absolute;
    left: 8px;
    top: 7px;
    width: 13px;
    height: 13px;
    color: var(--text-muted);
    pointer-events: none;
  }

  input {
    width: 100%;
    height: 27px;
    padding: 0 26px 0 27px;
    border: 1px solid var(--border);
    border-radius: 4px;
    background: var(--background);
    color: var(--text);
    font-size: 12px;
    font-family: var(--font-family-mono);
    outline: none;

    &:focus { border-color: var(--primary); }
    &::placeholder { font-family: var(--font-family-primary); color: var(--text-muted); }
  }

  button.clear {
    position: absolute;
    right: 4px;
    top: 5px;
    display: flex;
    padding: 3px;
    border: none;
    background: none;
    color: var(--text-muted);
    cursor: pointer;
    svg { width: 12px; height: 12px; }
    &:hover { color: var(--text); }
  }
`;

const flashUp = keyframes`
  from { background: color-mix(in srgb, var(--buy) 22%, transparent); }
  to { background: transparent; }
`;
const flashDn = keyframes`
  from { background: color-mix(in srgb, var(--sell) 22%, transparent); }
  to { background: transparent; }
`;

const TableWrap = styled.div`
  border: 1px solid var(--border);
  border-radius: 6px;
  overflow-x: auto;
  overflow-y: hidden;
  background: var(--surface);
  min-width: 0;
`;

const Cols = styled.div`
  display: grid;
  grid-template-columns: 26px minmax(0, 1.5fr) 96px 92px 84px 72px 132px;
  gap: 8px;
  align-items: center;
  padding: 7px 12px;
  background: var(--panel-header);
  border-bottom: 1px solid var(--border);
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.6px;
  text-transform: uppercase;
  color: var(--text-muted);
  min-width: 0;

  > * {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .r { text-align: right; }

  @media (max-width: 1100px) {
    grid-template-columns: 26px minmax(0, 1.4fr) 92px 84px 132px;
    .hide { display: none; }
  }
  @media (max-width: 700px) {
    grid-template-columns: 26px minmax(0, 1fr) 88px;
    .hide2 { display: none; }
  }
`;

const Line = styled.div`
  display: grid;
  grid-template-columns: 26px minmax(0, 1.5fr) 96px 92px 84px 72px 132px;
  gap: 8px;
  align-items: center;
  min-height: 36px;
  min-width: 0;
  padding: 0 12px;
  border-bottom: 1px solid color-mix(in srgb, var(--border) 60%, transparent);
  background: ${({ $linked }) =>
    $linked ? 'color-mix(in srgb, var(--primary) 10%, transparent)' : 'transparent'};
  animation: ${({ $flash }) =>
    $flash === 'up' ? flashUp : $flash === 'dn' ? flashDn : 'none'} 720ms ease;

  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }

  &:hover { background: var(--surface-light); }
  &:last-child { border-bottom: none; }

  > * { min-width: 0; }

  .name {
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 8px;
    overflow: hidden;

    b {
      flex-shrink: 0;
      font-size: 12.5px;
      font-weight: 700;
      font-family: var(--font-family-mono);
      white-space: nowrap;
    }
    span {
      flex: 1;
      min-width: 0;
      font-size: 11px;
      color: var(--text-muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      line-height: 1.3;
    }
  }

  .num, .chg {
    text-align: right;
    font-size: 11.5px;
    font-family: var(--font-family-mono);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    line-height: 1.3;
  }

  .chg {
    font-weight: 700;
    color: ${({ $up }) => ($up ? 'var(--buy)' : 'var(--sell)')};
  }

  .acts {
    display: flex;
    align-items: center;
    gap: 4px;
    justify-content: flex-end;
    min-width: 0;
    overflow: hidden;
  }

  @media (max-width: 1100px) {
    grid-template-columns: 26px minmax(0, 1.4fr) 92px 84px 132px;
    .hide { display: none; }
  }
  @media (max-width: 700px) {
    grid-template-columns: 26px minmax(0, 1fr) 88px;
    .hide2 { display: none; }
  }
`;

const StarBtn = styled.button`
  display: flex;
  padding: 0;
  border: none;
  background: none;
  color: ${({ $on }) => ($on ? 'var(--warning)' : 'var(--text-muted)')};
  cursor: pointer;

  svg { width: 13px; height: 13px; fill: ${({ $on }) => ($on ? 'var(--warning)' : 'none')}; }
  &:hover { color: var(--warning); }
`;

const MiniBtn = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 22px;
  border: 1px solid var(--border);
  border-radius: 3px;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;

  svg { width: 12px; height: 12px; }
  &:hover { color: var(--primary); border-color: var(--primary); }
`;

export default function MarketBrowser({ onOpenChart, onOpenTree, onOpenQuant, onOpenHeatmap, onOpenFlow, onOpenStream }) {
  const finnhubAvailable = useFinnhubAvailable();
  const { stats, status, error, retry } = useMarketStats();
  const [query, setQuery] = useState('');
  const [assetClass, setAssetClass] = useState('etf');
  const [theme, setTheme] = useState('all');
  const [etfBucket, setEtfBucket] = useState('all');
  const [watch, setWatch] = useState(() => loadDeskWatchlist());
  const [linked, setLinked] = useState(() => getLinked().symbol);

  useEffect(() => subscribeLink(({ symbol }) => setLinked(symbol)), []);

  useEffect(() => {
    try {
      const shelf = sessionStorage.getItem('qnv_etf_shelf');
      if (shelf) {
        setAssetClass('etf');
        setEtfBucket(shelf);
        sessionStorage.removeItem('qnv_etf_shelf');
      }
    } catch {
      /* noop */
    }
  }, []);

  useEffect(() => {
    setWatch(ensureFavoriteEtfs());
  }, []);

  useEffect(() => {
    const sync = () => setWatch(loadDeskWatchlist());
    window.addEventListener('qnv:watchlist', sync);
    return () => window.removeEventListener('qnv:watchlist', sync);
  }, []);

  const watched = useMemo(() => new Set(watch.map((w) => w.symbol)), [watch]);
  const classCounts = useMemo(() => countsByClass(), []);
  const etfCounts = useMemo(() => countsByEtfBucket(), []);

  const filtered = useMemo(
    () =>
      searchUniverse(query, {
        assetClass: assetClass === 'all' ? null : assetClass,
        theme: theme === 'all' ? null : theme,
        etfBucket: assetClass === 'etf' && etfBucket !== 'all' ? etfBucket : null,
      }),
    [query, assetClass, theme, etfBucket]
  );

  const refSyms = useMemo(() => {
    const linkedSym = linked;
    const fromRows = filtered.filter((a) => !a.live).map((a) => a.symbol);
    return [linkedSym, ...fromRows].filter(Boolean);
  }, [filtered, linked]);

  const { quotes } = useReferenceQuotes(refSyms, { limit: 48 });
  const indicative = useIndicativeQuotes(refSyms);
  const prevPx = useRef({});
  const [flash, setFlash] = useState({});

  const rows = useMemo(
    () =>
      filtered.map((a) => {
        const s = a.live ? stats[a.symbol] : quotes[a.symbol] || indicative[a.symbol];
        const delayed = Boolean(!a.live && quotes[a.symbol]);
        const sim = Boolean(!a.live && !quotes[a.symbol] && indicative[a.symbol]);
        return {
          ...a,
          price: Number(s?.price),
          changePct: Number(s?.changePct),
          volumeQuote: Number(s?.volumeQuote) || 0,
          high: Number(s?.high),
          low: Number(s?.low),
          delayed,
          sim,
        };
      }),
    [filtered, stats, quotes, indicative]
  );

  useEffect(() => {
    const next = {};
    rows.forEach((r) => {
      if (!Number.isFinite(r.price)) return;
      const prev = prevPx.current[r.symbol];
      if (Number.isFinite(prev) && prev !== r.price) {
        next[r.symbol] = r.price > prev ? 'up' : 'dn';
      }
      prevPx.current[r.symbol] = r.price;
    });
    if (Object.keys(next).length) {
      setFlash(next);
      const t = setTimeout(() => setFlash({}), 720);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [rows]);

  const liveCount = rows.filter((r) => r.live).length;

  const toggleWatch = (row) => {
    if (watched.has(row.symbol)) {
      setWatch(removeWatchSymbol(row.symbol));
      AlertManager.success(`${row.symbol} fuera de la watchlist`);
    } else {
      setWatch(
        upsertWatchSymbol({ symbol: row.symbol, name: row.name, price: 0, change: 0, pinned: true })
      );
      AlertManager.success(`${row.symbol} añadido a la watchlist`);
    }
  };

  const open = (fn, row) => {
    linkSymbol(row.symbol, 'markets');
    fn?.(row.symbol);
  };

  return (
    <Page>
      <PageHead
        icon={Globe}
        kicker="Trade"
        title="Markets"
        subtitle="Qué: universo por clase, con ETFs tipo Finviz. Qué importa: el ticker. LIVE = Binance; DELAYED = Yahoo (o Finnhub); REF = seed local (nunca LIVE)."
      >
        <Chip $tone="primary">{rows.length} símbolos</Chip>
        <Chip $tone={liveCount ? 'up' : 'muted'}>{liveCount} LIVE</Chip>
        {finnhubAvailable && <Chip $tone="warn">Finnhub DELAYED</Chip>}
        {onOpenHeatmap && (
          <GhostBtn type="button" onClick={() => onOpenHeatmap()}>
            <Grid3x3 /> Heatmap
          </GhostBtn>
        )}
        {onOpenStream && (
          <GhostBtn type="button" onClick={() => onOpenStream({})}>
            <Video /> Watch related live
          </GhostBtn>
        )}
      </PageHead>

      <Controls>
        <Row>
          <SearchBox>
            <Search className="i" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar ticker o nombre…"
              aria-label="Buscar símbolo"
            />
            {query && (
              <button className="clear" type="button" onClick={() => setQuery('')} aria-label="Limpiar">
                <X />
              </button>
            )}
          </SearchBox>
          <span className="lbl">Clase</span>
          <GhostBtn type="button" $active={assetClass === 'all'} onClick={() => setAssetClass('all')}>
            Todas
          </GhostBtn>
          {ASSET_CLASSES.map((c) => (
            <GhostBtn
              key={c.id}
              type="button"
              $active={assetClass === c.id}
              onClick={() => setAssetClass(c.id)}
            >
              {c.label} · {classCounts[c.id]}
            </GhostBtn>
          ))}
        </Row>
        <Row>
          <span className="lbl">Tema</span>
          <GhostBtn type="button" $active={theme === 'all'} onClick={() => setTheme('all')}>
            Todos
          </GhostBtn>
          {THEMES.map((t) => (
            <GhostBtn key={t.id} type="button" $active={theme === t.id} onClick={() => setTheme(t.id)}>
              {t.label}
            </GhostBtn>
          ))}
        </Row>
        {assetClass === 'etf' && (
          <Row>
            <span className="lbl">ETF shelf</span>
            <GhostBtn type="button" $active={etfBucket === 'all'} onClick={() => setEtfBucket('all')}>
              Todos
            </GhostBtn>
            {ETF_BUCKETS.map((b) => (
              <GhostBtn
                key={b.id}
                type="button"
                $active={etfBucket === b.id}
                onClick={() => setEtfBucket(b.id)}
              >
                {b.label} · {etfCounts[b.id] || 0}
              </GhostBtn>
            ))}
          </Row>
        )}
      </Controls>

      {(status === 'error' || status === 'stale') && (
        <StatusBanner
          tone={status === 'error' ? 'error' : 'warn'}
          message={`${error || 'Feed 24h intermitente'} — los tickers siguen navegables`}
          onRetry={retry}
        />
      )}

      <Body>
        <TableWrap>
          <Cols>
            <span />
            <span>Símbolo</span>
            <span className="r hide2">Último</span>
            <span className="r">24h</span>
            <span className="r hide">Vol 24h</span>
            <span className="hide">Feed</span>
            <span className="r hide2">Acciones</span>
          </Cols>
          {rows.length ? (
            rows.map((r) => (
              <Line key={r.symbol} $up={r.changePct >= 0} $linked={linked === r.symbol} $flash={flash[r.symbol]}>
                <StarBtn
                  type="button"
                  $on={watched.has(r.symbol)}
                  onClick={() => toggleWatch(r)}
                  title={watched.has(r.symbol) ? 'Quitar de watchlist' : 'Añadir a watchlist'}
                >
                  <Star />
                </StarBtn>
                <div className="name" title={`${r.symbol} · ${r.name}`}>
                  <b>{r.symbol}</b>
                  <span title={r.name}>{r.name}</span>
                </div>
                <div className="num hide2">
                  {Number.isFinite(r.price) && r.price > 0 ? fmtPrice(r.price) : '—'}
                </div>
                <div className="chg">
                  {Number.isFinite(r.changePct) ? fmtPct(r.changePct) : '—'}
                </div>
                <div className="num hide">
                  {r.live && r.volumeQuote ? `$${(r.volumeQuote / 1e6).toFixed(1)}M` : '—'}
                </div>
                <div className="hide">
                  <Chip
                    $tone={r.live ? 'up' : r.delayed ? 'warn' : 'muted'}
                    title={
                      r.live
                        ? 'Stream real de Binance'
                        : r.delayed
                        ? 'Quote delayed (Yahoo/Finnhub) — no L2'
                        : 'Tape indicativo local — no es un quote de mercado'
                    }
                  >
                    {r.live ? 'LIVE' : r.delayed ? 'DELAYED' : 'REF'}
                  </Chip>
                </div>
                <div className="acts hide2">
                  <MiniBtn type="button" title="Abrir en Chart" onClick={() => open(onOpenChart, r)}>
                    <CandlestickChart />
                  </MiniBtn>
                  <MiniBtn type="button" title="Abrir en Neural Tree" onClick={() => open(onOpenTree, r)}>
                    <Network />
                  </MiniBtn>
                  <MiniBtn type="button" title="Abrir en QUANT" onClick={() => open(onOpenQuant, r)}>
                    <Atom />
                  </MiniBtn>
                  <MiniBtn type="button" title="Abrir en FLOW" onClick={() => open(onOpenFlow, r)}>
                    <Waves />
                  </MiniBtn>
                  {onOpenStream && (
                    <MiniBtn
                      type="button"
                      title="Watch related live"
                      onClick={() => onOpenStream({ symbol: r.symbol })}
                    >
                      <Video />
                    </MiniBtn>
                  )}
                </div>
              </Line>
            ))
          ) : (
            <Empty>
              <strong>Sin resultados</strong>
              Prueba otro ticker, cambia de clase de activo o limpia el filtro de tema.
            </Empty>
          )}
        </TableWrap>

        <Note>
          <Globe />
          LIVE = Binance público. DELAYED = Yahoo via backend (o Finnhub). REF = seed local
          en ETFs — se mueve, no se etiqueta LIVE. Todos los ETFs entran como favoritos.
        </Note>
      </Body>
    </Page>
  );
}
