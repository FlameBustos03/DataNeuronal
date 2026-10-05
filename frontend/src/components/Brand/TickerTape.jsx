import React from 'react';
import styled, { keyframes } from 'styled-components';

const slide = keyframes`
  from { transform: translateX(0); }
  to { transform: translateX(-50%); }
`;

const Rail = styled.div`
  overflow: hidden;
  border-top: 1px solid var(--border);
  border-bottom: 1px solid var(--border);
  background: var(--surface);
  height: 32px;
  display: flex;
  align-items: center;
  user-select: none;
`;

const Track = styled.div`
  display: flex;
  width: max-content;
  animation: ${slide} 42s linear infinite;
  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`;

const Item = styled.span`
  display: inline-flex;
  align-items: baseline;
  gap: 8px;
  padding: 0 22px;
  font-family: var(--font-family-mono);
  font-size: 11px;
  white-space: nowrap;
  color: var(--text-secondary);
  border-right: 1px solid color-mix(in srgb, var(--border) 80%, transparent);

  .sym {
    color: var(--text);
    font-weight: 700;
    letter-spacing: 0.3px;
  }
  .chg {
    font-weight: 700;
    color: ${({ $up }) => ($up ? 'var(--buy)' : 'var(--sell)')};
  }
  .feed {
    font-size: 9px;
    font-weight: 700;
    letter-spacing: 0.6px;
    color: ${({ $live }) => ($live ? 'var(--buy)' : 'var(--warning)')};
  }
`;

export const TAPE = [
  { s: 'BTCUSD', chg: '+1.24%', up: true, live: true },
  { s: 'ETHUSD', chg: '−0.41%', up: false, live: true },
  { s: 'SOLUSD', chg: '+2.08%', up: true, live: true },
  { s: 'EURUSD', chg: '+0.12%', up: true, live: true },
  { s: 'GBPUSD', chg: '−0.08%', up: false, live: true },
  { s: 'SPY', chg: '+0.34%', up: true, live: false },
  { s: 'QQQ', chg: '−0.18%', up: false, live: false },
  { s: 'XAUUSD', chg: '+0.22%', up: true, live: false },
];

export default function TickerTape({ compact = false }) {
  const row = (
    <>
      {TAPE.map((t) => (
        <Item key={t.s} $up={t.up} $live={t.live}>
          <span className="sym">{t.s}</span>
          <span className="chg">{t.chg}</span>
          <span className="feed">{t.live ? 'LIVE' : 'DELAYED'}</span>
        </Item>
      ))}
    </>
  );
  return (
    <Rail aria-hidden="true" style={compact ? { height: 28 } : undefined}>
      <Track>
        {row}
        {row}
      </Track>
    </Rail>
  );
}
