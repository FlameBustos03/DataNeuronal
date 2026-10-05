import React from 'react';
import styled, { keyframes } from 'styled-components';

const draw = keyframes`
  from { stroke-dashoffset: 180; }
  to { stroke-dashoffset: 0; }
`;

const pulse = keyframes`
  0%, 100% { transform: scale(1); opacity: 1; }
  50% { transform: scale(1.35); opacity: 0.55; }
`;

const drift = keyframes`
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-3px); }
`;

const barGrow = keyframes`
  from { transform: scaleY(0.35); opacity: 0.4; }
  to { transform: scaleY(1); opacity: 1; }
`;

const heat = keyframes`
  0%, 100% { opacity: 0.45; }
  50% { opacity: 1; }
`;

const Wrap = styled.div`
  position: relative;
  width: 100%;
  max-width: 560px;
  aspect-ratio: 5 / 4.2;
  border: 1px solid var(--border);
  border-radius: 10px;
  background:
    radial-gradient(ellipse at 42% 38%, color-mix(in srgb, var(--primary) 16%, transparent), transparent 52%),
    radial-gradient(ellipse at 78% 78%, color-mix(in srgb, var(--sell) 8%, transparent), transparent 46%),
    var(--surface);
  overflow: hidden;
  animation: ${drift} 9s ease-in-out infinite;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.38);

  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`;

const Chrome = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  height: 30px;
  padding: 0 12px;
  border-bottom: 1px solid var(--border);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.6px;
  text-transform: uppercase;
  color: var(--text-muted);
  font-family: var(--font-family-mono);

  .live {
    margin-left: auto;
    color: var(--buy);
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--buy);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--buy) 22%, transparent);
  }
`;

const Stage = styled.div`
  display: grid;
  grid-template-columns: 1fr 92px;
  height: calc(100% - 30px);

  @media (max-width: 520px) {
    grid-template-columns: 1fr 72px;
  }
`;

const Tree = styled.svg`
  width: 100%;
  height: 100%;
  display: block;

  .limb {
    fill: none;
    stroke: var(--primary);
    stroke-width: 1.6;
    stroke-linecap: round;
    stroke-linejoin: round;
    stroke-dasharray: 180;
    stroke-dashoffset: 0;
    animation: ${draw} 1.4s ease both;
  }

  .node {
    transform-box: fill-box;
    transform-origin: center;
  }
  .node.pulse {
    animation: ${pulse} 2.6s ease-in-out infinite;
  }

  @media (prefers-reduced-motion: reduce) {
    .limb { animation: none; }
    .node.pulse { animation: none; }
  }
`;

const Heat = styled.div`
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  grid-template-rows: repeat(5, 1fr);
  gap: 3px;
  padding: 10px 10px 12px 6px;
  border-left: 1px solid var(--border);
`;

const Cell = styled.span`
  border-radius: 2px;
  background: ${({ $tone }) =>
    $tone === 'up' ? 'var(--buy)' : $tone === 'dn' ? 'var(--sell)' : 'var(--primary)'};
  opacity: ${({ $o }) => $o};
  animation: ${heat} ${({ $d }) => 2.2 + $d}s ease-in-out ${({ $d }) => $d}s infinite;
  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`;

const CandleRow = styled.div`
  position: absolute;
  left: 18px;
  right: 110px;
  bottom: 14px;
  height: 52px;
  display: flex;
  align-items: flex-end;
  gap: 4px;
  pointer-events: none;
  opacity: 0.55;

  span {
    width: 5px;
    border-radius: 1px;
    transform-origin: bottom;
    animation: ${barGrow} 700ms ease both;
  }

  @media (max-width: 520px) {
    right: 86px;
  }
  @media (prefers-reduced-motion: reduce) {
    span { animation: none; }
  }
`;

const CANDLES = [28, 40, 22, 48, 34, 52, 30, 44, 26, 50, 36, 42, 24, 46];
const HEAT = [
  'up', 'up', 'neu', 'dn',
  'up', 'neu', 'up', 'dn',
  'neu', 'up', 'dn', 'neu',
  'dn', 'neu', 'up', 'up',
  'up', 'dn', 'neu', 'up',
];

export default function HeroOrganism() {
  return (
    <Wrap aria-hidden="true">
      <Chrome>
        Neural Tree
        <span className="live">
          <span className="dot" />
          BTCUSD · LIVE
        </span>
      </Chrome>
      <Stage>
        <Tree viewBox="0 0 360 300">
          <path className="limb" d="M180 28 L180 272" style={{ animationDelay: '0ms' }} />
          <path className="limb" d="M180 72 L86 38 L48 78" style={{ animationDelay: '80ms' }} />
          <path className="limb" d="M180 72 L278 44 L312 86" style={{ animationDelay: '140ms' }} />
          <path className="limb" d="M180 148 L92 128 L64 168" style={{ animationDelay: '200ms' }} />
          <path className="limb" d="M180 148 L270 122 L304 158" style={{ animationDelay: '240ms' }} />
          <path className="limb" d="M180 214 L96 248 L58 236" style={{ animationDelay: '300ms' }} />
          <path className="limb" d="M180 214 L268 252 L318 228" style={{ animationDelay: '340ms' }} />
          <rect x="158" y="112" width="44" height="76" rx="6" fill="var(--primary)" />
          <rect x="170" y="126" width="20" height="48" rx="3" fill="var(--background)" opacity="0.38" />
          <circle className="node pulse" cx="86" cy="38" r="8" fill="var(--buy)" />
          <circle className="node" cx="48" cy="78" r="4.5" fill="var(--primary-light, #5B8CFF)" />
          <circle className="node pulse" cx="278" cy="44" r="6.5" fill="var(--primary-light, #5B8CFF)" style={{ animationDelay: '0.4s' }} />
          <circle className="node" cx="64" cy="168" r="5.5" fill="var(--buy)" />
          <circle className="node" cx="304" cy="158" r="5" fill="var(--sell)" />
          <circle className="node pulse" cx="58" cy="236" r="7" fill="var(--sell)" style={{ animationDelay: '0.8s' }} />
          <circle className="node" cx="318" cy="228" r="5" fill="var(--primary-light, #5B8CFF)" />
        </Tree>
        <Heat>
          {HEAT.map((tone, i) => (
            <Cell key={i} $tone={tone} $o={0.35 + (i % 5) * 0.12} $d={(i % 7) * 0.12} />
          ))}
        </Heat>
      </Stage>
      <CandleRow>
        {CANDLES.map((h, i) => (
          <span
            key={i}
            style={{
              height: h,
              background: i % 3 === 1 ? 'var(--sell)' : 'var(--buy)',
              animationDelay: `${i * 40}ms`,
            }}
          />
        ))}
      </CandleRow>
    </Wrap>
  );
}
