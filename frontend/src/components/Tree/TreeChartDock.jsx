import React from 'react';
import styled from 'styled-components';
import TraderChart from '../Chart/TraderChart';
import ConfluenceStrip from '../Confluence/ConfluenceStrip';

const Dock = styled.aside`
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  border-left: 1px solid var(--border);
  background: var(--surface);
  overflow: hidden;

  @media (max-width: 1100px) {
    border-left: none;
    border-top: 1px solid var(--border);
  }
`;

const Head = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 28px;
  padding: 0 10px;
  background: var(--panel-header);
  border-bottom: 1px solid var(--border);
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.4px;
  text-transform: uppercase;
  color: var(--text-secondary);
  flex-shrink: 0;
`;

const ChartBox = styled.div`
  flex: 1;
  min-height: 180px;
`;

const Badge = styled.span`
  font-size: 9px;
  font-weight: 700;
  color: ${({ $live }) => ($live ? 'var(--buy)' : 'var(--warning)')};
  border: 1px solid currentColor;
  border-radius: 2px;
  padding: 1px 5px;
`;

export default function TreeChartDock({
  symbol,
  candles,
  interval = '5m',
  status,
  verdict,
  lastPrice,
  onAddToNotebook,
  onOpenFlow,
}) {
  const live = status === 'live' || status === 'delayed';
  return (
    <Dock>
      <Head>
        <span>{symbol} · velas</span>
        <Badge $live={live}>{status || '—'}</Badge>
      </Head>
      <ChartBox>
        <TraderChart candles={candles} dataKey={`${symbol}-tree-dock`} interval={interval} />
      </ChartBox>
      <ConfluenceStrip
        compact
        symbol={symbol}
        verdict={verdict}
        onAddToNotebook={onAddToNotebook}
        onOpenFlow={onOpenFlow}
        lastPrice={lastPrice}
      />
    </Dock>
  );
}
