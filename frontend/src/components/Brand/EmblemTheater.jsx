import React from 'react';
import styled, { keyframes } from 'styled-components';
import { LogoMark } from './BrandLogo';
import TickerTape, { TAPE } from './TickerTape';

const fade = keyframes`
  from { opacity: 0; transform: translateY(12px); }
  to { opacity: 1; transform: translateY(0); }
`;

const Stage = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background:
    radial-gradient(ellipse at 42% 38%, color-mix(in srgb, var(--primary) 16%, transparent), transparent 52%),
    var(--background);
  position: relative;
  overflow: hidden;
`;

const Grid = styled.div`
  position: absolute;
  inset: 0;
  pointer-events: none;
  background-image:
    linear-gradient(color-mix(in srgb, var(--border) 50%, transparent) 1px, transparent 1px),
    linear-gradient(90deg, color-mix(in srgb, var(--border) 50%, transparent) 1px, transparent 1px);
  background-size: 48px 48px;
  mask-image: radial-gradient(ellipse at 45% 40%, black 18%, transparent 72%);
  opacity: 0.4;
`;

const Core = styled.div`
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 32px 28px 16px;
  animation: ${fade} 560ms ease both;
  text-align: center;

  .mark {
    filter: drop-shadow(0 8px 24px color-mix(in srgb, var(--primary) 16%, transparent));
  }

  .kicker {
    margin-top: 28px;
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 1.4px;
    text-transform: uppercase;
    color: var(--buy);
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }
  .dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--buy);
  }

  h2 {
    margin: 10px 0 0;
    font-size: clamp(22px, 2.6vw, 32px);
    font-weight: 700;
    letter-spacing: -0.7px;
    line-height: 1.15;
    max-width: 16ch;
  }

  p {
    margin: 10px 0 0;
    font-size: 13px;
    color: var(--text-secondary);
    max-width: 36ch;
    line-height: 1.45;
  }

  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`;

const Quotes = styled.div`
  display: flex;
  width: min(520px, 92%);
  margin: 28px auto 0;
  border: 1px solid var(--border);
  border-radius: 4px;
  overflow: hidden;
  background: var(--surface);
`;

const Q = styled.div`
  flex: 1;
  min-width: 0;
  padding: 10px 12px;
  border-right: 1px solid var(--border);
  text-align: left;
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
    margin-top: 3px;
  }
  .f {
    font-size: 8px;
    font-weight: 800;
    letter-spacing: 0.5px;
    color: ${({ $live }) => ($live ? 'var(--buy)' : 'var(--warning)')};
  }
`;

const Foot = styled.div`
  flex-shrink: 0;
`;

export default function EmblemTheater({
  markSize = 196,
  title = 'The market, collapsed into a decision.',
  lede = 'Neural Tree intelligence. Live tape. One verdict.',
}) {
  return (
    <Stage aria-hidden="true">
      <Grid />
      <Core>
        <span className="mark">
          <LogoMark size={markSize} animated />
        </span>
        <div className="kicker">
          <span className="dot" />
          LIVE · Neural Tree
        </div>
        <h2>{title}</h2>
        <p>{lede}</p>
        <Quotes>
          {TAPE.slice(0, 4).map((t) => (
            <Q key={t.s} $up={t.up} $live={t.live}>
              <div className="s">{t.s}</div>
              <div className="p">{t.chg}</div>
              <div className="f">{t.live ? 'LIVE' : 'DELAYED'}</div>
            </Q>
          ))}
        </Quotes>
      </Core>
      <Foot>
        <TickerTape compact />
      </Foot>
    </Stage>
  );
}
