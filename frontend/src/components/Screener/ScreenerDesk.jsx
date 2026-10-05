import React, { useMemo, useState } from 'react';
import styled from 'styled-components';
import { Scan, CandlestickChart, Network, Atom, Waves, BookOpen, RefreshCw } from 'lucide-react';
import { useMarketStats } from '../../hooks/useMarketStats';
import { useKlinePack } from '../../hooks/useKlinePack';
import { RSI_LIVE_PACK } from '../../hooks/useLiveMarket';
import { listConfluence } from '../../utils/confluenceBus';
import { runScreener, SCREENER_FILTERS, setupTag } from '../../utils/screener';
import { ASSET_CLASSES } from '../../utils/universe';
import { Page, PageHead, Body, Chip, GhostBtn, Empty, Note, fmtPct } from '../common/PageShell';
import { Skeleton, StatusBanner } from '../common/LoadState';
import { formatLocalTime } from '../../utils/localTime';

const Toolbar = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 8px 16px;
  border-bottom: 1px solid var(--border);
  background: var(--surface);
`;

const Table = styled.div`
  display: flex;
  flex-direction: column;
`;

const Head = styled.div`
  display: grid;
  grid-template-columns: 88px 72px 56px 90px minmax(0, 1fr) 88px;
  gap: 8px;
  padding: 6px 16px;
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.5px;
  text-transform: uppercase;
  color: var(--text-muted);
  border-bottom: 1px solid var(--border);
`;

const Row = styled.button`
  display: grid;
  grid-template-columns: 88px 72px 56px 90px minmax(0, 1fr) 88px;
  gap: 8px;
  align-items: center;
  padding: 8px 16px;
  border: none;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
  border-bottom: 1px solid color-mix(in srgb, var(--border) 55%, transparent);
  &:hover { background: var(--surface-light); }
`;

const Sym = styled.span`
  font-family: var(--font-family-mono);
  font-weight: 800;
  font-size: 12px;
`;

const Pct = styled.span`
  font-family: var(--font-family-mono);
  font-weight: 700;
  font-size: 12px;
  color: ${({ $up }) => ($up ? 'var(--buy)' : 'var(--sell)')};
`;

const Mini = styled.span`
  font-size: 10px;
  font-weight: 800;
  color: ${({ $tone }) =>
    $tone === 'up' ? 'var(--buy)' : $tone === 'down' ? 'var(--sell)' : $tone === 'mixed' ? 'var(--warning)' : 'var(--text-muted)'};
`;

export default function ScreenerDesk({
  onOpenChart,
  onOpenTree,
  onOpenQuant,
  onOpenFlow,
  onAddToNotebook,
}) {
  const { stats, status, error, retry, updatedAt } = useMarketStats();
  const { candlesBySymbol, status: rsiStatus } = useKlinePack(RSI_LIVE_PACK, { interval: '1h', limit: 80 });
  const [filter, setFilter] = useState('all');
  const [cls, setCls] = useState(null);
  const [tick, setTick] = useState(0);

  const { rows } = useMemo(() => {
    void tick;
    void listConfluence().length;
    return runScreener(stats, filter, { assetClass: cls, candlesBySymbol });
  }, [stats, filter, cls, tick, candlesBySymbol]);

  const refresh = () => {
    setTick((n) => n + 1);
    retry();
  };

  return (
    <Page>
      <PageHead
        icon={Scan}
        kicker="Trade"
        title="Screener"
        subtitle="Filtros accionables sobre el tape 24h + veredicto de confluencia. Click abre Chart y resalta el Tree."
      >
        <Chip $tone={status === 'live' ? 'up' : 'warn'}>{status === 'live' ? 'LIVE 24h' : status.toUpperCase()}</Chip>
        <Chip $tone={rsiStatus === 'live' ? 'up' : 'warn'}>
          {rsiStatus === 'live' ? 'RSI 1h ×12' : `RSI ${rsiStatus}`}
        </Chip>
        <GhostBtn type="button" onClick={refresh}>
          <RefreshCw size={12} /> Refresh
        </GhostBtn>
      </PageHead>
      <Toolbar>
        {SCREENER_FILTERS.map((f) => (
          <GhostBtn key={f.id} type="button" $active={filter === f.id} onClick={() => setFilter(f.id)}>
            {f.label}
          </GhostBtn>
        ))}
        <GhostBtn type="button" $active={!cls} onClick={() => setCls(null)}>
          Clases
        </GhostBtn>
        {ASSET_CLASSES.filter((c) => c.id === 'crypto' || c.id === 'etf').map((c) => (
          <GhostBtn key={c.id} type="button" $active={cls === c.id} onClick={() => setCls(c.id)}>
            {c.label}
          </GhostBtn>
        ))}
      </Toolbar>
      {status === 'error' && <StatusBanner tone="error" message={error} onRetry={retry} />}
      {status === 'loading' && !rows.length ? (
        <Body>
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} $h="36px" style={{ marginBottom: 6 }} />
          ))}
        </Body>
      ) : !rows.length ? (
        <Empty $minH="220px">
          <strong>Sin hits para este filtro</strong>
          El screener no inventa setups. Cambia el filtro o espera al book 24h.
        </Empty>
      ) : (
        <Body style={{ padding: 0 }}>
          <Head>
            <span>Ticker</span>
            <span>%</span>
            <span>RSI</span>
            <span>Setup</span>
            <span>Confluence</span>
            <span>Abrir</span>
          </Head>
          <Table>
            {rows.slice(0, 40).map((r) => (
              <Row
                key={r.symbol}
                type="button"
                onClick={() => {
                  onOpenChart?.(r.symbol);
                  onOpenTree?.(r.symbol);
                }}
              >
                <Sym title={r.name}>{r.symbol.replace('USD', '')}</Sym>
                <Pct $up={r.changePct >= 0}>{fmtPct(r.changePct)}</Pct>
                <span style={{ fontFamily: 'var(--font-family-mono)', fontSize: 11, fontWeight: 700 }}>
                  {r.rsiLive ? r.rsi.toFixed(0) : '—'}
                </span>
                <Chip $tone={r.tags.includes('compra') ? 'up' : r.tags.includes('venta') ? 'down' : 'muted'}>
                  {setupTag(r)}
                </Chip>
                <Mini $tone={r.confluence?.tone}>
                  {r.confluence ? `${r.confluence.action} · ${r.confluence.score100}` : '—'}
                </Mini>
                <span style={{ display: 'flex', gap: 4 }} onClick={(e) => e.stopPropagation()}>
                  <GhostBtn type="button" onClick={() => onOpenChart?.(r.symbol)}>
                    <CandlestickChart size={11} />
                  </GhostBtn>
                  <GhostBtn type="button" onClick={() => onOpenTree?.(r.symbol)}>
                    <Network size={11} />
                  </GhostBtn>
                  <GhostBtn type="button" onClick={() => onOpenQuant?.(r.symbol)}>
                    <Atom size={11} />
                  </GhostBtn>
                  <GhostBtn type="button" onClick={() => onOpenFlow?.(r.symbol)}>
                    <Waves size={11} />
                  </GhostBtn>
                  {onAddToNotebook && (
                    <GhostBtn
                      type="button"
                      onClick={() =>
                        onAddToNotebook({
                          symbol: r.symbol,
                          source: 'screener',
                          setup: setupTag(r),
                          title: `${r.symbol} · Screener ${setupTag(r)}`,
                        })
                      }
                    >
                      <BookOpen size={11} />
                    </GhostBtn>
                  )}
                </span>
              </Row>
            ))}
          </Table>
          <Note style={{ margin: 12 }}>
            RSI Wilder 1h en 12 pares LIVE. Sin velas, oversold/overbought cae a proxy 24h (no se etiqueta RSI).
            {updatedAt ? ` · book ${formatLocalTime(updatedAt)}` : ''}
          </Note>
        </Body>
      )}
    </Page>
  );
}
