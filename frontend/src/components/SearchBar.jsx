import React, { useEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import { Search, X } from 'lucide-react';
import { isLiveSymbol } from '../hooks/useLiveMarket';
import { UNIVERSE, assetClassLabel } from '../utils/universe';

const SearchContainer = styled.div`
  position: relative;
  width: 100%;
`;

const SearchInputWrapper = styled.div`
  position: relative;
  display: flex;
  align-items: center;
  height: 28px;
  background: var(--background);
  border: 1px solid var(--border);
  border-radius: 3px;
  transition: border-color 120ms ease;

  &:focus-within {
    border-color: var(--primary);
  }

  > svg {
    position: absolute;
    left: 8px;
    color: var(--text-muted);
    width: 14px;
    height: 14px;
    stroke-width: 1.75;
    pointer-events: none;
  }
`;

const SearchInput = styled.input`
  flex: 1;
  background: transparent;
  border: none;
  color: var(--text);
  padding: 0 28px 0 28px;
  font-size: 12px;
  outline: none;
  height: 100%;
  font-family: var(--font-family-mono);

  &::placeholder {
    color: var(--text-muted);
    font-family: var(--font-family-primary);
  }
`;

const ClearButton = styled.button`
  position: absolute;
  right: 4px;
  background: none;
  border: none;
  color: var(--text-muted);
  cursor: pointer;
  display: flex;
  padding: 4px;
  svg { width: 12px; height: 12px; }
  &:hover { color: var(--text); }
`;

const ResultsDropdown = styled.div`
  position: absolute;
  top: calc(100% + 4px);
  left: 0;
  right: 0;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 3px;
  max-height: 300px;
  overflow-y: auto;
  z-index: 200;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
`;

const ResultItem = styled.button`
  width: 100%;
  display: grid;
  grid-template-columns: 1fr auto auto;
  gap: 10px;
  align-items: center;
  padding: 8px 10px;
  border: none;
  border-bottom: 1px solid color-mix(in srgb, var(--border) 70%, transparent);
  background: transparent;
  color: var(--text);
  cursor: pointer;
  text-align: left;

  &:hover { background: var(--surface-light); }

  .sym {
    font-weight: 700;
    font-size: 12px;
    font-family: var(--font-family-mono);
  }
  .name {
    font-size: 11px;
    color: var(--text-muted);
  }
  .type {
    font-size: 9px;
    color: var(--text-muted);
    text-transform: uppercase;
  }
`;

const LiveTag = styled.span`
  font-size: 8px;
  font-weight: 800;
  letter-spacing: 0.3px;
  padding: 1px 4px;
  border-radius: 2px;
  border: 1px solid currentColor;
  color: ${({ $live }) => ($live ? 'var(--buy)' : 'var(--text-muted)')};
`;

const ASSETS = UNIVERSE.map((a) => ({
  symbol: a.symbol,
  name: a.name,
  type: assetClassLabel(a.assetClass),
}));

export default function SearchBar({ onSearch }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  const results = ASSETS.filter((a) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return a.symbol.toLowerCase().includes(q) || a.name.toLowerCase().includes(q);
  }).slice(0, 10);

  useEffect(() => {
    const onDoc = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const select = (asset) => {
    setQuery(asset.symbol);
    setOpen(false);
    onSearch?.({ ...asset, id: asset.symbol, live: isLiveSymbol(asset.symbol) });
  };

  return (
    <SearchContainer ref={ref}>
      <SearchInputWrapper>
        <Search />
        <SearchInput
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder="Search symbol…"
          aria-label="Search symbols"
        />
        {query && (
          <ClearButton onClick={() => setQuery('')} aria-label="Clear">
            <X />
          </ClearButton>
        )}
      </SearchInputWrapper>

      {open && (
        <ResultsDropdown>
          {results.map((asset) => {
            const live = isLiveSymbol(asset.symbol);
            return (
              <ResultItem key={asset.symbol} onClick={() => select(asset)}>
                <div>
                  <div className="sym">{asset.symbol}</div>
                  <div className="name">{asset.name}</div>
                </div>
                <LiveTag $live={live} title={live ? 'Stream real de Binance' : 'Quote delayed de Yahoo, no es LIVE'}>
                  {live ? 'LIVE' : 'DELAYED'}
                </LiveTag>
                <div className="type">{asset.type}</div>
              </ResultItem>
            );
          })}
          {results.length === 0 && (
            <div style={{ padding: 10, color: 'var(--text-muted)', fontSize: 11 }}>No matches</div>
          )}
        </ResultsDropdown>
      )}
    </SearchContainer>
  );
}
