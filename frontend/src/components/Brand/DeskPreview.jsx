import React from 'react';
import styled, { keyframes } from 'styled-components';
import { TAPE } from './TickerTape';

const pulse = keyframes`
  0%, 100% { opacity: 1; }
  50% { opacity: 0.35; }
`;

const grow = keyframes`
  from { transform: scaleY(0.4); opacity: 0.5; }
  to { transform: scaleY(1); opacity: 1; }
`;

const Shell = styled.div`
  display: flex;
  flex-direction: column;
  min-height: 0;
  height: 100%;
  background: var(--background);
  border: 1px solid var(--border);
  overflow: hidden;
  color: var(--text);

  ${({ $fill }) =>
    $fill
      ? `
    border: none;
    border-radius: 0;
  `
      : `
    border-radius: 6px;
    min-height: 420px;
    max-height: 560px;
  `}
`;

const Top = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  height: 36px;
  padding: 0 12px;
  background: var(--surface);
  border-bottom: 1px solid var(--border);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.5px;
  text-transform: uppercase;
  color: var(--text-muted);
  flex-shrink: 0;

  .sym {
    font-family: var(--font-family-mono);
    color: var(--text);
    font-size: 12px;
    letter-spacing: 0;
    text-transform: none;
  }
  .live {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--buy);
    font-family: var(--font-family-mono);
    margin-left: auto;
  }
  .dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--buy);
    animation: ${pulse} 2.2s ease-in-out infinite;
  }
  @media (prefers-reduced-motion: reduce) {
    .dot { animation: none; }
  }
`;

const Quotes = styled.div`
  display: flex;
  gap: 0;
  flex-shrink: 0;
  border-bottom: 1px solid var(--border);
  background: var(--surface);
  overflow: hidden;
`;

const Quote = styled.div`
  flex: 1;
  min-width: 0;
  border-right: 1px solid var(--border);
  padding: 8px 10px;
  &:last-child { border-right: none; }
  .s {
    font-family: var(--font-family-mono);
    font-size: 10px;
    font-weight: 700;
    color: var(--text);
  }
  .p {
    font-family: var(--font-family-mono);
    font-size: 13px;
    font-weight: 700;
    color: ${({ $up }) => ($up ? 'var(--buy)' : 'var(--sell)')};
    margin-top: 2px;
  }
  .f {
    font-size: 8px;
    font-weight: 800;
    letter-spacing: 0.6px;
    color: ${({ $live }) => ($live ? 'var(--buy)' : 'var(--warning)')};
  }
`;

const Grid = styled.div`
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) 148px 132px;
  grid-template-rows: 1fr 96px;

  @media (max-width: 1100px) {
    grid-template-columns: minmax(0, 1.2fr) 120px;
    grid-template-rows: 1fr 96px;
    .heat { display: none; }
  }
`;

const Chart = styled.div`
  position: relative;
  border-right: 1px solid var(--border);
  background-image:
    linear-gradient(color-mix(in srgb, var(--border) 55%, transparent) 1px, transparent 1px),
    linear-gradient(90deg, color-mix(in srgb, var(--border) 55%, transparent) 1px, transparent 1px);
  background-size: 28px 28px;
  display: flex;
  align-items: flex-end;
  gap: 4px;
  padding: 16px 12px 12px;
  overflow: hidden;

  .c {
    flex: 1;
    max-width: 9px;
    border-radius: 1px;
    transform-origin: bottom;
    animation: ${grow} 640ms ease both;
  }
  @media (prefers-reduced-motion: reduce) {
    .c { animation: none; }
  }
`;

const Tree = styled.div`
  border-right: 1px solid var(--border);
  background: radial-gradient(circle at 50% 42%, color-mix(in srgb, var(--primary) 16%, transparent), transparent 62%);
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 0;

  .node {
    animation: ${pulse} 2.6s ease-in-out infinite;
  }
  @media (prefers-reduced-motion: reduce) {
    .node { animation: none; }
  }
`;

const Heat = styled.div`
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  grid-template-rows: repeat(5, 1fr);
  gap: 3px;
  padding: 10px;
`;

const Cell = styled.span`
  border-radius: 1px;
  background: ${({ $t }) =>
    $t === 'u' ? 'var(--buy)' : $t === 'd' ? 'var(--sell)' : 'var(--primary)'};
  opacity: ${({ $o }) => $o};
`;

const Quant = styled.div`
  grid-column: 1 / 2;
  border-top: 1px solid var(--border);
  border-right: 1px solid var(--border);
  padding: 10px 12px;
  display: flex;
  align-items: center;
  gap: 16px;
  background: var(--surface);
  min-width: 0;

  .v {
    font-size: 18px;
    font-weight: 800;
    letter-spacing: -0.4px;
    color: var(--buy);
  }
  .m {
    font-family: var(--font-family-mono);
    font-size: 10px;
    color: var(--text-muted);
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    font-size: 10.5px;
    color: var(--text-secondary);
    line-height: 1.45;
  }
`;

const Flow = styled.div`
  grid-column: 2 / -1;
  border-top: 1px solid var(--border);
  padding: 10px 12px;
  background: var(--surface);
  font-family: var(--font-family-mono);
  font-size: 10px;
  color: var(--text-secondary);

  .h {
    font-size: 9px;
    font-weight: 800;
    letter-spacing: 0.7px;
    text-transform: uppercase;
    color: var(--text-muted);
    margin-bottom: 6px;
  }
  .r {
    display: flex;
    justify-content: space-between;
    padding: 2px 0;
  }
  .bid { color: var(--buy); }
  .ask { color: var(--sell); }
`;

const Foot = styled.div`
  flex-shrink: 0;
  height: 28px;
  display: flex;
  align-items: center;
  padding: 0 12px;
  border-top: 1px solid var(--border);
  font-size: 10px;
  color: var(--text-muted);
  letter-spacing: 0.2px;
`;

const BARS = [38, 52, 34, 64, 48, 72, 44, 80, 56, 68, 42, 76, 50, 88, 60, 70, 46, 82, 54, 74, 40, 66, 58, 90, 48, 78];
const HEAT = 'uudnd uuund nduun dnuud unduu'.replace(/ /g, '').split('');

export default function DeskPreview({ fill = false, caption = 'Trusted by serious market operators · paper desk' }) {
  return (
    <Shell $fill={fill} aria-hidden="true">
      <Top>
        QuantumNeuronalView
        <span className="sym">BTCUSD</span>
        1h
        <span className="live">
          <span className="dot" />
          LIVE
        </span>
      </Top>
      <Quotes>
        {TAPE.slice(0, 4).map((t) => (
          <Quote key={t.s} $up={t.up} $live={t.live}>
            <div className="s">{t.s}</div>
            <div className="p">{t.chg}</div>
            <div className="f">{t.live ? 'LIVE' : 'DELAYED'}</div>
          </Quote>
        ))}
      </Quotes>
      <Grid>
        <Chart>
          {BARS.map((h, i) => (
            <span
              key={i}
              className="c"
              style={{
                height: `${h}%`,
                background: i % 4 === 2 ? 'var(--sell)' : 'var(--buy)',
                animationDelay: `${i * 18}ms`,
              }}
            />
          ))}
        </Chart>
        <Tree>
          <svg viewBox="0 0 120 160" width="88%" height="88%">
            <line x1="60" y1="8" x2="60" y2="152" stroke="var(--primary)" strokeWidth="1.4" />
            <line x1="60" y1="36" x2="22" y2="18" stroke="var(--primary)" strokeWidth="1.2" />
            <line x1="60" y1="36" x2="100" y2="22" stroke="var(--primary)" strokeWidth="1.2" />
            <line x1="60" y1="88" x2="20" y2="118" stroke="var(--buy)" strokeWidth="1.2" />
            <line x1="60" y1="88" x2="102" y2="124" stroke="var(--sell)" strokeWidth="1.2" />
            <rect x="50" y="56" width="20" height="36" rx="3" fill="var(--primary)" />
            <circle className="node" cx="22" cy="18" r="5" fill="var(--buy)" />
            <circle cx="100" cy="22" r="4" fill="var(--primary-light, #5B8CFF)" />
            <circle className="node" cx="20" cy="118" r="5" fill="var(--buy)" style={{ animationDelay: '0.6s' }} />
            <circle cx="102" cy="124" r="5" fill="var(--sell)" />
          </svg>
        </Tree>
        <Heat className="heat">
          {HEAT.map((t, i) => (
            <Cell key={i} $t={t} $o={0.32 + (i % 5) * 0.13} />
          ))}
        </Heat>
        <Quant>
          <div>
            <div className="v">COMPRA</div>
            <div className="m">68% · BTCUSD · paper</div>
          </div>
          <ul>
            <li>Regime aligned with tree cluster</li>
            <li>Net bid visible on FLOW</li>
          </ul>
        </Quant>
        <Flow>
          <div className="h">FLOW · L2</div>
          <div className="r">
            <span className="bid">67,420.1</span>
            <span>1.24</span>
          </div>
          <div className="r">
            <span className="bid">67,418.8</span>
            <span>0.80</span>
          </div>
          <div className="r">
            <span className="ask">67,421.4</span>
            <span>0.92</span>
          </div>
        </Flow>
      </Grid>
      <Foot>{caption}</Foot>
    </Shell>
  );
}
