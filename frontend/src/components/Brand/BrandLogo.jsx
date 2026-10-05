import React from 'react';
import styled, { keyframes, css } from 'styled-components';

/**
 * QuantumNeuronalView emblem — "The Collapse"
 *
 * Incomplete orbit  = quantum field (uncollapsed probability, not an atom)
 * Three-node lattice = neural tree reduced to a decision (root + two states)
 * Directed spike     = market impulse / the trade that collapses the wave
 *
 * Not a candlestick. Not a brain. Not a chart-line. One silhouette.
 */

const pulse = keyframes`
  0%, 100% { opacity: 0.9; }
  50% { opacity: 0.2; }
`;

const draw = keyframes`
  from { stroke-dashoffset: 1; }
  to { stroke-dashoffset: 0; }
`;

const fadeNode = keyframes`
  from { opacity: 0; transform: scale(0.6); }
  to { opacity: 1; transform: scale(1); }
`;

const Mark = styled.svg`
  display: block;
  flex-shrink: 0;
  overflow: visible;

  .orbit,
  .spike,
  .lattice {
    fill: none;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  ${({ $animated }) =>
    $animated
      ? css`
          .orbit,
          .spike {
            stroke-dasharray: 1;
            stroke-dashoffset: 1;
            animation: ${draw} 1.15s ease forwards;
          }
          .spike { animation-delay: 280ms; }
          .lattice { animation: ${draw} 0.7s ease 0.45s forwards; stroke-dasharray: 1; stroke-dashoffset: 1; }
          .node {
            opacity: 0;
            transform-box: fill-box;
            transform-origin: center;
            animation: ${fadeNode} 0.45s ease 0.7s forwards;
          }
          .pulse-ring {
            animation: ${pulse} 2.6s ease-in-out 1.1s infinite;
          }
        `
      : css`
          .pulse-ring { display: none; }
        `}

  @media (prefers-reduced-motion: reduce) {
    .orbit,
    .spike,
    .lattice,
    .node,
    .pulse-ring {
      animation: none !important;
      stroke-dashoffset: 0;
      opacity: 1;
    }
    .pulse-ring { display: none; }
  }
`;

const Lockup = styled.span`
  display: inline-flex;
  align-items: center;
  gap: ${({ $size }) => Math.max(8, Math.round($size * 0.28))}px;
  user-select: none;
`;

const Word = styled.span`
  display: flex;
  flex-direction: column;
  line-height: 1;
  min-width: 0;

  .wordmark {
    font-family: var(--font-family-primary);
    font-size: ${({ $size }) => Math.round($size * 0.48)}px;
    font-weight: 700;
    letter-spacing: -0.6px;
    color: ${({ $mono }) => ($mono ? 'currentColor' : 'var(--text)')};
    white-space: nowrap;

    em {
      font-style: normal;
      color: ${({ $mono }) => ($mono ? 'currentColor' : 'var(--primary)')};
    }
  }

  .tagline {
    margin-top: 4px;
    font-family: var(--font-family-mono);
    font-size: ${({ $size }) => Math.max(7, Math.round($size * 0.22))}px;
    font-weight: 600;
    letter-spacing: 1.6px;
    text-transform: uppercase;
    color: ${({ $mono }) => ($mono ? 'currentColor' : 'var(--text-muted)')};
    opacity: ${({ $mono }) => ($mono ? 0.65 : 1)};
    white-space: nowrap;
  }
`;

const Badge = styled.span`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: ${({ $size }) => $size}px;
  height: ${({ $size }) => $size}px;
  border-radius: ${({ $size }) => Math.round($size * 0.22)}px;
  background: var(--surface);
  border: 1px solid var(--border);
  flex-shrink: 0;
`;

const tokens = {
  color: {
    orbit: 'var(--primary, #2962FF)',
    lattice: 'var(--primary, #2962FF)',
    spike: 'var(--primary-light, #5B8CFF)',
    apex: 'var(--primary, #2962FF)',
    buy: 'var(--buy, #26A69A)',
    sell: 'var(--sell, #EF5350)',
  },
  mono: {
    orbit: 'currentColor',
    lattice: 'currentColor',
    spike: 'currentColor',
    apex: 'currentColor',
    buy: 'currentColor',
    sell: 'currentColor',
  },
};

/**
 * LogoMark — emblem only.
 * @param {'color'|'mono'} tone  mono uses currentColor (on-dark / on-light / print)
 */
export function LogoMark({
  size = 32,
  tone = 'color',
  animated = false,
  compact,
  ...rest
}) {
  const c = tokens[tone] || tokens.color;
  const isCompact = compact ?? size < 22;
  const strokeOrbit = isCompact ? 3.2 : 2.4;
  const strokeIn = isCompact ? 2.2 : 1.65;

  return (
    <Mark
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      $animated={animated}
      aria-hidden="true"
      {...rest}
    >
      {/* Quantum orbit — incomplete, never an atom */}
      <path
        className="orbit"
        d="M33.2 10.8 A 16.2 16.2 0 1 0 31.4 37.4"
        stroke={c.orbit}
        strokeWidth={strokeOrbit}
        pathLength="1"
      />
      {/* Market impulse — the collapse / Q-tail */}
      <path
        className="spike"
        d="M31.4 37.4 L43.2 44.2"
        stroke={c.spike}
        strokeWidth={isCompact ? 3 : 2.4}
        pathLength="1"
      />
      {/* Neural lattice — three-node decision tree */}
      <path
        className="lattice"
        d="M22.5 31.2 L14.2 16.8 M22.5 31.2 L31.6 17.4"
        stroke={c.lattice}
        strokeWidth={strokeIn}
        pathLength="1"
        opacity={tone === 'mono' ? 0.85 : 1}
      />
      {!isCompact && (
        <circle
          className="pulse-ring"
          cx="22.5"
          cy="31.2"
          r="6.2"
          stroke={c.apex}
          strokeWidth="1.2"
          fill="none"
        />
      )}
      <circle className="node" cx="22.5" cy="31.2" r={isCompact ? 3.4 : 3.1} fill={c.apex} />
      <circle className="node" cx="14.2" cy="16.8" r={isCompact ? 2.8 : 3} fill={c.buy} />
      <circle className="node" cx="31.6" cy="17.4" r={isCompact ? 2.8 : 3} fill={c.sell} />
    </Mark>
  );
}

export function LogoWordmark({ size = 32, tagline = false, tone = 'color', ...rest }) {
  return (
    <Word $size={size} $mono={tone === 'mono'} {...rest}>
      <span className="wordmark">
        Quantum<em>Neuronal</em>View
      </span>
      {tagline && <span className="tagline">Neural Tree · Quant</span>}
    </Word>
  );
}

export function LogoFull({
  size = 32,
  tagline = true,
  tone = 'color',
  animated = false,
  ...rest
}) {
  return (
    <Lockup $size={size} {...rest}>
      <LogoMark size={size} tone={tone} animated={animated} />
      <LogoWordmark size={size} tagline={tagline} tone={tone} />
    </Lockup>
  );
}

export function LogoBadge({ size = 36, tone = 'color', animated = false, ...rest }) {
  const inner = Math.round(size * 0.68);
  return (
    <Badge $size={size} {...rest}>
      <LogoMark size={inner} tone={tone} animated={animated} />
    </Badge>
  );
}

/* Compat — existing imports keep working */
export const BrandGlyph = LogoMark;
export const BrandIcon = LogoMark;
export const BrandBadge = LogoBadge;

export default function BrandLogo({
  size = 28,
  variant = 'full',
  tagline = true,
  animated = false,
  tone = 'color',
  ...rest
}) {
  if (variant === 'icon' || variant === 'mark') {
    return <LogoMark size={size} tone={tone} animated={animated} {...rest} />;
  }
  if (variant === 'badge') {
    return <LogoBadge size={size} tone={tone} animated={animated} {...rest} />;
  }
  if (variant === 'wordmark') {
    return <LogoWordmark size={size} tagline={tagline} tone={tone} {...rest} />;
  }
  return <LogoFull size={size} tagline={tagline} tone={tone} animated={animated} {...rest} />;
}
