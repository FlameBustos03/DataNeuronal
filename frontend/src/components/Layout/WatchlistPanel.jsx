import React, { useMemo, useState } from 'react';
import styled from 'styled-components';
import { Pin, Plus, Search, X } from 'lucide-react';
import { isLiveSymbol } from '../../hooks/useLiveMarket';
import { FALLBACK_WATCHLIST } from '../../utils/deskWatchlist';

const Panel = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--surface);
  border-right: 1px solid var(--border);
  min-width: 0;
`;

const Head = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 32px;
  padding: 0 10px;
  background: var(--panel-header);
  border-bottom: 1px solid var(--border);
  font-size: 11px;
  font-weight: 600;
  color: var(--text-secondary);
  letter-spacing: 0.3px;
  text-transform: uppercase;
`;

const LiveDot = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 10px;
  color: ${({ $live }) => ($live ? 'var(--buy)' : 'var(--warning)')};
  text-transform: none;
  font-weight: 600;

  &::before {
    content: '';
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: currentColor;
    ${({ $live }) => ($live ? 'animation: blink 2s infinite;' : '')}
  }

  @keyframes blink {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.35; }
  }
`;

const SearchRow = styled.div`
  display: flex;
  gap: 4px;
  padding: 6px 8px;
  border-bottom: 1px solid var(--border);

  input {
    flex: 1;
    height: 24px;
    border: 1px solid var(--border);
    background: var(--background);
    color: var(--text);
    border-radius: 3px;
    padding: 0 8px 0 24px;
    font-size: 11px;
    font-family: var(--font-family-mono);
    outline: none;
    &:focus { border-color: var(--primary); }
  }

  .wrap { position: relative; flex: 1; }
  svg.search {
    position: absolute; left: 6px; top: 5px; width: 12px; height: 12px; color: var(--text-muted);
  }
`;

const AddBtn = styled.button`
  height: 24px;
  width: 24px;
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text-muted);
  border-radius: 3px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  &:hover { color: var(--primary); border-color: var(--primary); }
  svg { width: 12px; height: 12px; }
`;

const Cols = styled.div`
  display: grid;
  grid-template-columns: 16px 1fr 62px 48px;
  gap: 4px;
  padding: 4px 8px;
  font-size: 10px;
  color: var(--text-muted);
  border-bottom: 1px solid var(--border);
`;

const Body = styled.div`
  flex: 1;
  overflow-y: auto;
  min-height: 0;
`;

const Row = styled.div`
  display: grid;
  grid-template-columns: 16px 1fr 62px 48px;
  gap: 4px;
  width: 100%;
  padding: 5px 8px;
  border-bottom: 1px solid color-mix(in srgb, var(--border) 70%, transparent);
  background: ${({ $active }) => ($active ? 'color-mix(in srgb, var(--primary) 12%, transparent)' : 'transparent')};
  align-items: center;
`;

const Hit = styled.button`
  border: none;
  background: transparent;
  color: var(--text);
  cursor: pointer;
  text-align: left;
  padding: 0;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 5px;

  .ticker {
    font-size: 12px;
    font-weight: 600;
    font-family: var(--font-family-mono);
  }
  .tag {
    font-size: 8px;
    font-weight: 700;
    color: ${({ $live }) => ($live ? 'var(--buy)' : 'var(--text-muted)')};
    border: 1px solid currentColor;
    border-radius: 2px;
    padding: 0 3px;
  }
`;

const IconMini = styled.button`
  border: none;
  background: none;
  color: ${({ $on }) => ($on ? 'var(--primary)' : 'var(--text-muted)')};
  cursor: pointer;
  padding: 0;
  display: flex;
  svg { width: 11px; height: 11px; }
  &:hover { color: var(--text); }
`;

const Price = styled.div`
  font-family: var(--font-family-mono);
  font-size: 11px;
  text-align: right;
`;

const Chg = styled.div`
  font-family: var(--font-family-mono);
  font-size: 11px;
  font-weight: 600;
  text-align: right;
  color: ${({ $up }) => ($up ? 'var(--buy)' : 'var(--sell)')};
`;

export const DEFAULT_WATCHLIST = FALLBACK_WATCHLIST;

const fmtPrice = (p) => {
  if (p >= 1000) return p.toLocaleString(undefined, { maximumFractionDigits: 0 });
  if (p >= 10) return p.toFixed(2);
  return p.toFixed(4);
};

export default function WatchlistPanel({
  items = FALLBACK_WATCHLIST,
  tickers = {},
  streamStatus = 'connecting',
  activeSymbol,
  onSelect,
  onPin,
  onAdd,
  onRemove,
}) {
  const [q, setQ] = useState('');
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    const list = [...items].sort((a, b) => Number(b.pinned) - Number(a.pinned));
    if (!s) return list;
    return list.filter((i) => i.symbol.toLowerCase().includes(s) || (i.name || '').toLowerCase().includes(s));
  }, [items, q]);

  return (
    <Panel>
      <Head title={`Feed ${streamStatus}. LIVE solo si hay precio de Binance. Sin precio no se marca LIVE.`}>
        <span>Watchlist</span>
        <LiveDot $live={false}>LIVE / DLY / REF</LiveDot>
      </Head>
      <SearchRow>
        <div className="wrap">
          <Search className="search" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Filter / add symbol"
            aria-label="Filter watchlist"
          />
        </div>
        <AddBtn
          type="button"
          title="Add filtered symbol"
          onClick={() => {
            const sym = q.trim().toUpperCase();
            if (sym) onAdd?.({ symbol: sym, name: sym, price: 0, change: 0, pinned: true });
            setQ('');
          }}
        >
          <Plus />
        </AddBtn>
      </SearchRow>
      <Cols>
        <span />
        <span>Symbol</span>
        <span style={{ textAlign: 'right' }}>Last</span>
        <span style={{ textAlign: 'right' }}>Chg%</span>
      </Cols>
      <Body>
        {filtered.map((item) => {
          const t = tickers[item.symbol];
          const price = t?.price ?? item.price;
          const change = t?.changePct ?? item.change;
          const up = Number(change) >= 0;
          const liveSym = isLiveSymbol(item.symbol);
          const px = Number(price);
          const ch = Number(change);
          const hasPx = Number.isFinite(px) && px > 0;
          const delayed = t?.source === 'yahoo' || t?.source === 'finnhub' || t?.feed === 'DELAYED' || t?.data_source === 'delayed';
          const tag = !hasPx ? '—' : liveSym ? 'LIVE' : delayed ? 'DLY' : 'REF';
          return (
            <Row key={item.symbol} $active={activeSymbol === item.symbol}>
              <IconMini $on={item.pinned} type="button" title="Pin" onClick={() => onPin?.(item.symbol)}>
                <Pin />
              </IconMini>
              <Hit
                $live={liveSym}
                type="button"
                onClick={() => onSelect?.({ ...item, price, change })}
              >
                <span className="ticker">{item.symbol}</span>
                <span className="tag">{tag}</span>
              </Hit>
              <Price>{px > 0 ? fmtPrice(px) : '—'}</Price>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 2 }}>
                <Chg $up={up}>
                  {Number.isFinite(ch) && px > 0 ? `${ch >= 0 ? '+' : ''}${ch.toFixed(2)}` : '—'}
                </Chg>
                {onRemove && (
                  <IconMini type="button" title="Remove" onClick={() => onRemove(item.symbol)}>
                    <X />
                  </IconMini>
                )}
              </div>
            </Row>
          );
        })}
      </Body>
    </Panel>
  );
}
