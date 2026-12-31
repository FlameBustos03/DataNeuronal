import React, { useCallback, useEffect, useMemo, useState } from 'react';
import styled from 'styled-components';
import {
  RefreshCw,
  Grid3x3,
  TrendingUp,
  TrendingDown,
  Minus,
  Network,
  CandlestickChart,
  Atom,
  Waves,
  BookOpen,
} from 'lucide-react';
import { useMarketStats } from '../../hooks/useMarketStats';
import { ASSET_CLASSES, getAsset, assetClassLabel } from '../../utils/universe';
import { linkSymbol, getLinked, subscribeLink } from '../../utils/linkBus';
import { ErrorCenter, HeatSkeleton, StatusBanner } from '../common/LoadState';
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
import { formatLocalTime } from '../../utils/localTime';

const MATRIX = 5;
const CELLS = MATRIX * MATRIX;

const Filters = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 16px;
  background: var(--panel-header);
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

const Zones = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
  align-items: start;

  @media (max-width: 1080px) {
    grid-template-columns: 1fr;
  }
`;

const Zone = styled.section`
  border: 1px solid
    ${({ $side }) =>
      $side === 'up'
        ? 'color-mix(in srgb, var(--buy) 42%, var(--border))'
        : 'color-mix(in srgb, var(--sell) 42%, var(--border))'};
  border-radius: 8px;
  overflow: hidden;
  background: ${({ $side }) =>
    $side === 'up'
      ? 'color-mix(in srgb, var(--buy) 5%, var(--surface))'
      : 'color-mix(in srgb, var(--sell) 5%, var(--surface))'};
`;

const ZoneHead = styled.header`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 12px;
  border-bottom: 1px solid
    ${({ $side }) =>
      $side === 'up'
        ? 'color-mix(in srgb, var(--buy) 30%, var(--border))'
        : 'color-mix(in srgb, var(--sell) 30%, var(--border))'};
  background: ${({ $side }) =>
    $side === 'up'
      ? 'color-mix(in srgb, var(--buy) 12%, transparent)'
      : 'color-mix(in srgb, var(--sell) 12%, transparent)'};

  h2 {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 12px;
    font-weight: 800;
    letter-spacing: 0.4px;
    text-transform: uppercase;
    color: ${({ $side }) => ($side === 'up' ? 'var(--buy)' : 'var(--sell)')};
  }

  .stat {
    font-size: 11px;
    font-family: var(--font-family-mono);
    font-weight: 700;
    color: ${({ $side }) => ($side === 'up' ? 'var(--buy)' : 'var(--sell)')};
  }
`;

/** 5×5 matrix. Cells keep a square-ish aspect so tickers stay large. */
const Matrix = styled.div`
  display: grid;
  grid-template-columns: repeat(${MATRIX}, minmax(0, 1fr));
  gap: 3px;
  padding: 3px;

  @media (max-width: 560px) {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
`;

const heatColor = (v, side) => {
  const a = Math.min(1, Math.abs(Number(v) || 0) / 6);
  if (!Number.isFinite(v) || Math.abs(v) < 0.05) return 'color-mix(in srgb, var(--surface-light) 90%, transparent)';
  const base = side === 'up' ? 'var(--buy)' : 'var(--sell)';
  const pct = Math.round(22 + a * 68);
  return `color-mix(in srgb, ${base} ${pct}%, var(--background))`;
};

const CellBtn = styled.button`
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  align-items: flex-start;
  gap: 4px;
  aspect-ratio: 1.15 / 1;
  min-height: 108px;
  padding: 10px 11px;
  border: 1px solid
    ${({ $linked }) => ($linked ? 'var(--primary)' : 'color-mix(in srgb, var(--border) 55%, transparent)')};
  border-radius: 5px;
  background: ${({ $v, $side }) => heatColor($v, $side)};
  color: #fff;
  cursor: pointer;
  text-align: left;
  overflow: hidden;
  transition: transform 120ms ease, filter 120ms ease, border-color 120ms ease;

  &:hover {
    filter: brightness(1.16);
    transform: translateY(-2px);
    border-color: #fff6;
    z-index: 2;
  }

  .sym {
    font-size: 16px;
    font-weight: 800;
    font-family: var(--font-family-mono);
    letter-spacing: -0.3px;
    text-shadow: 0 1px 2px rgba(0, 0, 0, 0.35);
  }

  .cls {
    font-size: 8.5px;
    font-weight: 700;
    letter-spacing: 0.5px;
    text-transform: uppercase;
    color: rgba(255, 255, 255, 0.72);
  }

  .chg {
    font-size: 20px;
    font-weight: 800;
    font-family: var(--font-family-mono);
    letter-spacing: -0.6px;
    text-shadow: 0 1px 2px rgba(0, 0, 0, 0.35);
  }

  .px {
    font-size: 10px;
    font-family: var(--font-family-mono);
    color: rgba(255, 255, 255, 0.78);
  }

  @media (max-width: 900px) {
    min-height: 86px;
    .sym { font-size: 13px; }
    .chg { font-size: 16px; }
  }
`;

const EmptyCell = styled.div`
  aspect-ratio: 1.15 / 1;
  min-height: 108px;
  border: 1px dashed color-mix(in srgb, var(--border) 80%, transparent);
  border-radius: 5px;
  background: color-mix(in srgb, var(--background) 70%, transparent);
  opacity: 0.45;
`;

const FlatStrip = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  padding: 10px 12px;
  border: 1px dashed var(--border);
  border-radius: 6px;
  background: var(--surface);
  align-items: center;

  .t {
    font-size: 9px;
    font-weight: 700;
    letter-spacing: 0.7px;
    text-transform: uppercase;
    color: var(--text-muted);
    margin-right: 4px;
  }
`;

const FlatPill = styled.button`
  height: 24px;
  padding: 0 9px;
  border: 1px solid var(--border);
  border-radius: 3px;
  background: var(--surface-light);
  color: var(--text-secondary);
  font-size: 10.5px;
  font-weight: 700;
  font-family: var(--font-family-mono);
  cursor: pointer;

  &:hover { color: var(--text); border-color: var(--primary); }
`;

const LegendRow = styled.div`
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
  font-size: 10.5px;
  color: var(--text-muted);

  .scale {
    display: flex;
    align-items: center;
    gap: 2px;
  }
  .box {
    width: 26px;
    height: 11px;
    border-radius: 2px;
  }
`;

const Detail = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
  gap: 10px;
  padding: 11px 12px;
  border: 1px solid var(--border);
  border-left: 3px solid var(--primary);
  border-radius: 6px;
  background: var(--surface);

  .k {
    font-size: 9px;
    font-weight: 700;
    letter-spacing: 0.6px;
    text-transform: uppercase;
    color: var(--text-muted);
  }
  .v {
    margin-top: 2px;
    font-size: 13px;
    font-weight: 700;
    font-family: var(--font-family-mono);
  }
  .actions {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }
`;

function toRows(stats) {
  return Object.entries(stats || {})
    .map(([symbol, s]) => {
      const meta = getAsset(symbol);
      return {
        symbol,
        name: meta?.name || symbol,
        assetClass: meta?.assetClass || 'crypto',
        price: Number(s?.price),
        changePct: Number(s?.changePct),
        volumeQuote: Number(s?.volumeQuote) || 0,
        high: Number(s?.high),
        low: Number(s?.low),
      };
    })
    .filter((r) => Number.isFinite(r.changePct));
}

function padMatrix(rows) {
  const slice = (rows || []).slice(0, CELLS);
  while (slice.length < CELLS) slice.push(null);
  return slice;
}

function Cell({ row, side, linked, onPick }) {
  if (!row) return <EmptyCell aria-hidden />;
  return (
    <CellBtn
      type="button"
      $v={row.changePct}
      $side={side}
      $linked={linked}
      onClick={() => onPick(row)}
      title={`${row.name}\nÚltimo ${fmtPrice(row.price)}\n24h ${fmtPct(row.changePct)}\nVol $${(row.volumeQuote / 1e6).toFixed(1)}M\nClick → enlaza el símbolo en todo el desk`}
    >
      <div>
        <div className="sym">{row.symbol.replace('USD', '')}</div>
        <div className="cls">{assetClassLabel(row.assetClass)}</div>
      </div>
      <div>
        <div className="chg">{fmtPct(row.changePct)}</div>
        <div className="px">{fmtPrice(row.price)}</div>
      </div>
    </CellBtn>
  );
}

export default function Heatmap({ onOpenInTree, onOpenInChart, onOpenInQuant, onOpenInFlow, onAddToNotebook, onOpenRotation, onOpenScreener }) {
  const { stats, status, error, updatedAt, retry } = useMarketStats();
  const [assetClass, setAssetClass] = useState('all');
  const [sortBy, setSortBy] = useState('move'); // move | volume
  const [linked, setLinked] = useState(() => getLinked().symbol);
  const [detail, setDetail] = useState(null);

  useEffect(() => subscribeLink(({ symbol }) => setLinked(symbol)), []);

  const rows = useMemo(() => toRows(stats), [stats]);

  const filtered = useMemo(() => {
    const base = assetClass === 'all' ? rows : rows.filter((r) => r.assetClass === assetClass);
    return sortBy === 'volume'
      ? [...base].sort((a, b) => b.volumeQuote - a.volumeQuote)
      : base;
  }, [rows, assetClass, sortBy]);

  const { greens, reds, flats } = useMemo(() => {
    const up = filtered.filter((r) => r.changePct > 0.05).sort((a, b) => b.changePct - a.changePct);
    const down = filtered.filter((r) => r.changePct < -0.05).sort((a, b) => a.changePct - b.changePct);
    const flat = filtered.filter((r) => Math.abs(r.changePct) <= 0.05);
    return {
      greens: sortBy === 'volume' ? up.sort((a, b) => b.volumeQuote - a.volumeQuote) : up,
      reds: sortBy === 'volume' ? down.sort((a, b) => b.volumeQuote - a.volumeQuote) : down,
      flats: flat,
    };
  }, [filtered, sortBy]);

  const pick = useCallback((row) => {
    setDetail(row);
    linkSymbol(row.symbol, 'heatmap');
  }, []);

  const classCounts = useMemo(() => {
    const out = { all: rows.length };
    rows.forEach((r) => {
      out[r.assetClass] = (out[r.assetClass] || 0) + 1;
    });
    return out;
  }, [rows]);

  const avg = filtered.length
    ? filtered.reduce((a, r) => a + r.changePct, 0) / filtered.length
    : null;
  const breadth = filtered.length ? greens.length / filtered.length : null;

  const showSkeleton = status === 'loading' && !rows.length;

  return (
    <Page>
      <PageHead
        icon={Grid3x3}
        kicker="Intelligence"
        title="Heatmap 5×5"
        subtitle="Qué: matriz verde/rojo. Qué importa: quién lidera. Click → Chart + Tree highlight."
      >
        <Chip $tone={avg == null ? 'muted' : avg >= 0 ? 'up' : 'down'}>
          Basket {avg == null ? '—' : fmtPct(avg)}
        </Chip>
        <Chip $tone={status === 'live' ? 'up' : status === 'stale' ? 'warn' : 'muted'}>
          {status === 'live' ? 'LIVE 24h' : status === 'stale' ? 'STALE' : status === 'loading' ? 'CARGANDO' : 'OFFLINE'}
          {updatedAt ? ` · ${formatLocalTime(updatedAt)}` : ''}
        </Chip>
        <GhostBtn type="button" onClick={retry} title="Refrescar el libro de 24h">
          <RefreshCw /> Refresh
        </GhostBtn>
        {onOpenRotation && (
          <GhostBtn type="button" onClick={onOpenRotation} title="Matriz de co-move y sector rotation">
            Corr / sectors
          </GhostBtn>
        )}
        {onOpenScreener && (
          <GhostBtn type="button" onClick={onOpenScreener} title="Screener de setups">
            Screener
          </GhostBtn>
        )}
      </PageHead>

      <Filters>
        <span className="lbl">Clase</span>
        <GhostBtn type="button" $active={assetClass === 'all'} onClick={() => setAssetClass('all')}>
          Todas · {classCounts.all || 0}
        </GhostBtn>
        {ASSET_CLASSES.map((c) => (
          <GhostBtn
            key={c.id}
            type="button"
            $active={assetClass === c.id}
            disabled={!classCounts[c.id]}
            onClick={() => setAssetClass(c.id)}
            title={
              classCounts[c.id]
                ? `${c.label} · ${classCounts[c.id]} con feed live`
                : `${c.label} — sin feed live en este build`
            }
          >
            {c.label} · {classCounts[c.id] || 0}
          </GhostBtn>
        ))}
        <span style={{ marginLeft: 'auto' }} />
        <span className="lbl">Orden</span>
        <GhostBtn type="button" $active={sortBy === 'move'} onClick={() => setSortBy('move')}>
          Movimiento
        </GhostBtn>
        <GhostBtn type="button" $active={sortBy === 'volume'} onClick={() => setSortBy('volume')}>
          Volumen
        </GhostBtn>
      </Filters>

      {(status === 'error' || status === 'stale') && (
        <StatusBanner
          tone={status === 'error' ? 'error' : 'warn'}
          message={error || 'Feed 24h intermitente'}
          onRetry={retry}
        />
      )}

      {showSkeleton ? (
        <HeatSkeleton />
      ) : !rows.length ? (
        <ErrorCenter message={error || 'Sin libro 24h disponible'} onRetry={retry} minH="240px" />
      ) : (
        <Body>
          {detail && (
            <Detail>
              <div>
                <div className="k">Símbolo</div>
                <div className="v">
                  {detail.symbol} · {detail.name}
                </div>
              </div>
              <div>
                <div className="k">Último</div>
                <div className="v">{fmtPrice(detail.price)}</div>
              </div>
              <div>
                <div className="k">24h</div>
                <div className="v" style={{ color: detail.changePct >= 0 ? 'var(--buy)' : 'var(--sell)' }}>
                  {fmtPct(detail.changePct)}
                </div>
              </div>
              <div>
                <div className="k">Rango 24h</div>
                <div className="v">
                  {fmtPrice(detail.low)} – {fmtPrice(detail.high)}
                </div>
              </div>
              <div>
                <div className="k">Volumen</div>
                <div className="v">${(detail.volumeQuote / 1e6).toFixed(1)}M</div>
              </div>
              <div className="actions">
                {onOpenInChart && (
                  <GhostBtn type="button" onClick={() => onOpenInChart(detail.symbol)}>
                    <CandlestickChart /> Chart
                  </GhostBtn>
                )}
                {onOpenInTree && (
                  <GhostBtn type="button" onClick={() => onOpenInTree(detail.symbol)}>
                    <Network /> Tree
                  </GhostBtn>
                )}
                {onOpenInQuant && (
                  <GhostBtn type="button" onClick={() => onOpenInQuant(detail.symbol)}>
                    <Atom /> Quant
                  </GhostBtn>
                )}
                {onOpenInFlow && (
                  <GhostBtn type="button" onClick={() => onOpenInFlow(detail.symbol)}>
                    <Waves /> FLOW
                  </GhostBtn>
                )}
                {onAddToNotebook && (
                  <GhostBtn
                    type="button"
                    onClick={() =>
                      onAddToNotebook({
                        symbol: detail.symbol,
                        source: 'heatmap',
                        title: `${detail.symbol} · heatmap`,
                      })
                    }
                  >
                    <BookOpen /> Note
                  </GhostBtn>
                )}
              </div>
            </Detail>
          )}

          <Zones>
            <Zone $side="up">
              <ZoneHead $side="up">
                <h2>
                  <TrendingUp size={14} /> Zona verde · gainers
                </h2>
                <span className="stat">
                  {Math.min(CELLS, greens.length)} de {greens.length} · amplitud {breadth == null ? '—' : `${Math.round(breadth * 100)}%`}
                </span>
              </ZoneHead>
              {greens.length ? (
                <Matrix>
                  {padMatrix(greens).map((r, i) => (
                    <Cell
                      key={r?.symbol || `g-${i}`}
                      row={r}
                      side="up"
                      linked={r && linked === r.symbol}
                      onPick={pick}
                    />
                  ))}
                </Matrix>
              ) : (
                <Empty $minH="140px">
                  <strong>Nadie en verde</strong>
                  Todo el filtro actual cotiza plano o en rojo.
                </Empty>
              )}
            </Zone>

            <Zone $side="down">
              <ZoneHead $side="down">
                <h2>
                  <TrendingDown size={14} /> Zona roja · losers
                </h2>
                <span className="stat">
                  {Math.min(CELLS, reds.length)} de {reds.length} · {reds.length && filtered.length ? `${Math.round((reds.length / filtered.length) * 100)}%` : '—'}
                </span>
              </ZoneHead>
              {reds.length ? (
                <Matrix>
                  {padMatrix(reds).map((r, i) => (
                    <Cell
                      key={r?.symbol || `r-${i}`}
                      row={r}
                      side="down"
                      linked={r && linked === r.symbol}
                      onPick={pick}
                    />
                  ))}
                </Matrix>
              ) : (
                <Empty $minH="140px">
                  <strong>Nadie en rojo</strong>
                  Tape comprador en el filtro actual.
                </Empty>
              )}
            </Zone>
          </Zones>

          {flats.length > 0 && (
            <FlatStrip>
              <Minus size={12} color="var(--text-muted)" />
              <span className="t">Planos (±0.05%)</span>
              {flats.map((r) => (
                <FlatPill key={r.symbol} type="button" onClick={() => pick(r)}>
                  {r.symbol.replace('USD', '')} {fmtPct(r.changePct)}
                </FlatPill>
              ))}
            </FlatStrip>
          )}

          <LegendRow>
            <span>Intensidad = magnitud del movimiento 24h</span>
            <span className="scale">
              <span className="box" style={{ background: heatColor(-6, 'down') }} />
              <span className="box" style={{ background: heatColor(-3, 'down') }} />
              <span className="box" style={{ background: heatColor(-1, 'down') }} />
              <span className="box" style={{ background: heatColor(0, 'up') }} />
              <span className="box" style={{ background: heatColor(1, 'up') }} />
              <span className="box" style={{ background: heatColor(3, 'up') }} />
              <span className="box" style={{ background: heatColor(6, 'up') }} />
            </span>
            <span>-6% → 0 → +6%</span>
          </LegendRow>

          <Note>
            Cada zona es una matriz 5×5 (máximo 25). El “de N” es el tape filtrado; la cuadrícula no lo pinta entero. Solo feed LIVE (Binance). ETFs viven en Markets (REF / DELAYED), no aquí.
          </Note>
        </Body>
      )}
    </Page>
  );
}
