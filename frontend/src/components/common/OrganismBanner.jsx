import React from 'react';
import styled from 'styled-components';
import { useMarketRegime } from '../../hooks/useMarketRegime';

const Bar = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ $compact }) => ($compact ? '8px' : '12px')};
  padding: ${({ $compact }) => ($compact ? '3px 10px' : '8px 16px')};
  border-bottom: 1px solid var(--border);
  background: color-mix(in srgb, ${({ $color }) => $color || 'var(--primary)'} 8%, var(--surface));
  flex-shrink: 0;
  min-width: 0;
  height: ${({ $compact }) => ($compact ? '26px' : 'auto')};

  .heart {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: ${({ $color }) => $color || 'var(--primary)'};
    flex-shrink: 0;
    animation: org-beat ${({ $pulse }) => $pulse || 3200}ms ease-in-out infinite;
  }

  .kicker {
    font-size: ${({ $compact }) => ($compact ? '8px' : '9px')};
    font-weight: 800;
    letter-spacing: 0.8px;
    text-transform: uppercase;
    color: ${({ $color }) => $color || 'var(--primary)'};
    white-space: nowrap;
  }

  .label {
    font-size: ${({ $compact }) => ($compact ? '11px' : '12px')};
    font-weight: 800;
    color: var(--text);
    white-space: nowrap;
  }

  .story {
    font-size: 11px;
    color: var(--text-secondary);
    line-height: 1.35;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    display: ${({ $compact }) => ($compact ? 'none' : 'block')};
  }

  .avg {
    margin-left: auto;
    font-size: ${({ $compact }) => ($compact ? '11px' : '12px')};
    font-weight: 800;
    font-family: var(--font-family-mono);
    color: ${({ $tone }) =>
      $tone === 'up' ? 'var(--buy)' : $tone === 'down' ? 'var(--sell)' : 'var(--text-muted)'};
    white-space: nowrap;
  }

  @keyframes org-beat {
    0%, 100% { transform: scale(1); opacity: 1; }
    50% { transform: scale(1.55); opacity: 0.4; }
  }

  @media (prefers-reduced-motion: reduce) {
    .heart { animation: none; }
  }

  @media (max-width: 720px) {
    .story { display: none; }
  }
`;

/** Market Organism — régimen vivo del desk, no un banner de marketing. */
export default function OrganismBanner({ compact = false }) {
  const { regime } = useMarketRegime();
  const avg = regime.avg;
  return (
    <Bar
      $compact={compact}
      $color={regime.color}
      $pulse={regime.pulseMs}
      $tone={regime.tone}
      title={regime.story}
    >
      <span className="heart" />
      <span className="kicker">{compact ? 'Organism' : 'Market Organism'}</span>
      <span className="label">{regime.label}</span>
      <span className="story">{regime.story}</span>
      {avg != null && Number.isFinite(avg) && (
        <span className="avg">
          {avg >= 0 ? '+' : ''}
          {avg.toFixed(2)}%
        </span>
      )}
    </Bar>
  );
}
