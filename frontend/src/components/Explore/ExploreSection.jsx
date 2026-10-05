import React, { useEffect, useState } from 'react';
import styled from 'styled-components';
import {
  Compass, Flame, TrendingDown, TrendingUp, Waves, Atom,
} from 'lucide-react';
import { fetch24hStats } from '../../hooks/useLiveMarket';
import { Skeleton, StatusBanner } from '../common/LoadState';
import { FAMILIES, NAV_SECTIONS } from '../../utils/deskMap';
import { ETF_BUCKETS } from '../../utils/universe';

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

const Meta = styled.div`
  display: flex;
  gap: 14px;
  font-size: 11px;
  font-family: var(--font-family-mono);
  color: var(--text-secondary);

  .k { color: var(--text-muted); margin-right: 4px; text-transform: uppercase; font-size: 9px; }
`;

const SectionTitle = styled.h2`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 14px 14px 8px;
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.4px;
  color: var(--text-secondary);
`;

const MoversRow = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 6px;
  padding: 0 14px;
`;

const MoverCard = styled.button`
  background: var(--surface);
  border: 1px solid var(--border);
  border-left: 3px solid ${({ $up }) => ($up ? 'var(--buy)' : 'var(--sell)')};
  border-radius: 3px;
  padding: 10px;
  text-align: left;
  color: inherit;
  cursor: pointer;
  width: 100%;

  &:hover { border-color: var(--primary); }

  .sym {
    font-size: 12px;
    font-weight: 700;
    font-family: var(--font-family-mono);
    display: flex;
    justify-content: space-between;
  }
  .px {
    margin-top: 4px;
    font-size: 11px;
    color: var(--text-secondary);
    font-family: var(--font-family-mono);
  }
  .chg {
    margin-top: 4px;
    font-size: 14px;
    font-weight: 700;
    font-family: var(--font-family-mono);
    color: ${({ $up }) => ($up ? 'var(--buy)' : 'var(--sell)')};
  }
`;

const JumpGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 6px;
  padding: 0 14px 24px;
`;

const Jump = styled.button`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px;
  border: 1px solid var(--border);
  border-radius: 3px;
  background: var(--surface);
  color: var(--text);
  cursor: pointer;
  text-align: left;

  &:hover {
    border-color: ${({ $accent }) => $accent};
  }

  svg { color: ${({ $accent }) => $accent}; flex-shrink: 0; }

  .t { font-size: 12px; font-weight: 700; }
  .d { font-size: 10px; color: var(--text-muted); margin-top: 2px; line-height: 1.35; }
`;

const MOVER_UNIVERSE = ['BTCUSD', 'ETHUSD', 'SOLUSD', 'BNBUSD', 'XRPUSD', 'DOGEUSD', 'LINKUSD', 'AVAXUSD', 'DYDX'];

const JUMP_ACCENT = {
  trade: '#2962FF',
  intelligence: '#26A69A',
  analyze: '#9C27B0',
  live: '#EF5350',
  desk: '#A1A4B0',
};

const fmtPx = (p) =>
  p >= 1000 ? p.toLocaleString(undefined, { maximumFractionDigits: 0 }) : p >= 10 ? p.toFixed(2) : p.toFixed(4);

export default function ExploreSection({ onNavigate, onOpenChart, onOpenFlow, onOpenQuant }) {
  const [movers, setMovers] = useState([]);
  const [live, setLive] = useState(false);
  const [status, setStatus] = useState('loading');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let cancelled = false;
    const abort = new AbortController();

    const load = async () => {
      setStatus((prev) => (prev === 'live' ? 'live' : 'loading'));
      try {
        const stats = await fetch24hStats(MOVER_UNIVERSE, { signal: abort.signal });
        if (cancelled) return;
        const rows = Object.entries(stats).map(([symbol, s]) => ({ symbol, ...s }));
        rows.sort((a, b) => Math.abs(b.changePct) - Math.abs(a.changePct));
        if (rows.length) {
          setMovers(rows.slice(0, 8));
          setLive(true);
          setStatus('live');
          setErrorMsg('');
        } else {
          setLive(false);
          setStatus('error');
          setErrorMsg('Movers unavailable');
        }
      } catch (err) {
        if (cancelled || err?.name === 'AbortError') return;
        setLive(false);
        setStatus('error');
        setErrorMsg('Movers offline — jumps still work');
      }
    };

    load();
    const id = setInterval(load, 60000);
    return () => {
      cancelled = true;
      abort.abort();
      clearInterval(id);
    };
  }, []);

  const avgMove = movers.length
    ? movers.reduce((a, m) => a + m.changePct, 0) / movers.length
    : 0;

  return (
    <Wrap>
      <Head>
        <h1>
          <Compass size={16} color="var(--primary)" />
          Explore · mapa del desk
        </h1>
        <Meta>
          <span>
            <span className="k">Bias</span>
            <span style={{ color: avgMove >= 0 ? 'var(--buy)' : 'var(--sell)' }}>
              {avgMove >= 0 ? '+' : ''}
              {avgMove.toFixed(2)}%
            </span>
          </span>
          <span>
            <span className="k">Feed</span>
            {live ? 'LIVE' : status === 'loading' ? '…' : 'OFF'}
          </span>
        </Meta>
      </Head>

      {status === 'error' && <StatusBanner tone="warn" message={errorMsg} />}

      <SectionTitle>
        <Flame size={13} color="var(--warning)" />
        Top movers · 24h · click → Chart
      </SectionTitle>
      <MoversRow>
        {status === 'loading' &&
          !movers.length &&
          Array.from({ length: 8 }).map((_, i) => (
            <div key={i} style={{ border: '1px solid var(--border)', borderRadius: 3, padding: 10 }}>
              <Skeleton $w="50%" $h="12px" />
              <div style={{ marginTop: 8 }}>
                <Skeleton $w="40%" $h="11px" />
              </div>
            </div>
          ))}
        {movers.map((m) => (
          <MoverCard
            key={m.symbol}
            $up={m.changePct >= 0}
            type="button"
            title={`Abrir ${m.symbol} en Chart`}
            onClick={() => onOpenChart?.(m.symbol)}
          >
            <div className="sym">
              {m.symbol}
              {m.changePct >= 0 ? (
                <TrendingUp size={13} color="var(--buy)" />
              ) : (
                <TrendingDown size={13} color="var(--sell)" />
              )}
            </div>
            <div className="px">{fmtPx(m.price)}</div>
            <div className="chg">
              {m.changePct >= 0 ? '+' : ''}
              {m.changePct.toFixed(2)}%
            </div>
          </MoverCard>
        ))}
      </MoversRow>

      {movers[0] && (onOpenFlow || onOpenQuant) && (
        <JumpGrid>
          {onOpenFlow && (
            <Jump $accent="#2962FF" onClick={() => onOpenFlow(movers[0].symbol)}>
              <Waves size={18} />
              <div>
                <div className="t">FLOW · {movers[0].symbol}</div>
                <div className="d">Actuar en paper con el líder del día</div>
              </div>
            </Jump>
          )}
          {onOpenQuant && (
            <Jump $accent="#9C27B0" onClick={() => onOpenQuant(movers[0].symbol)}>
              <Atom size={18} />
              <div>
                <div className="t">QUANT · {movers[0].symbol}</div>
                <div className="d">Veredicto + por qué antes de operar</div>
              </div>
            </Jump>
          )}
        </JumpGrid>
      )}

      <SectionTitle>
        <Compass size={13} color="#26A69A" />
        ETF shelves · click → Markets
      </SectionTitle>
      <JumpGrid>
        {ETF_BUCKETS.map((b) => (
          <Jump
            key={b.id}
            $accent="#26A69A"
            onClick={() => {
              try {
                sessionStorage.setItem('qnv_etf_shelf', b.id);
              } catch {
                /* noop */
              }
              onNavigate?.('markets');
            }}
          >
            <Compass size={18} />
            <div>
              <div className="t">{b.label}</div>
              <div className="d">Filtra el universo ETF en Markets</div>
            </div>
          </Jump>
        ))}
      </JumpGrid>

      {NAV_SECTIONS.map((fam) => (
        <React.Fragment key={fam.id}>
          <SectionTitle>
            <Compass size={13} color={JUMP_ACCENT[fam.id] || 'var(--primary)'} />
            {fam.label}
            <span style={{ fontWeight: 500, textTransform: 'none', color: 'var(--text-muted)' }}>
              · {FAMILIES.find((f) => f.id === fam.id)?.hint}
            </span>
          </SectionTitle>
          <JumpGrid>
            {fam.items.map((d) => {
              const Icon = d.icon;
              return (
                <Jump
                  key={d.id}
                  $accent={JUMP_ACCENT[fam.id] || '#2962FF'}
                  onClick={() => onNavigate?.(d.id)}
                >
                  <Icon size={18} />
                  <div>
                    <div className="t">{d.label}</div>
                    <div className="d">{d.what}</div>
                  </div>
                </Jump>
              );
            })}
          </JumpGrid>
        </React.Fragment>
      ))}
    </Wrap>
  );
}
