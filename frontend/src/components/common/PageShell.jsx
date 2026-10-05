import React from 'react';
import styled from 'styled-components';

/**
 * Shared page furniture so every desk section reads like the same product:
 * sticky header, sub-navigation, cards and tiles on one spacing scale.
 */

export const Page = styled.div`
  height: 100%;
  min-height: 0;
  overflow-y: auto;
  background: var(--background);
  display: flex;
  flex-direction: column;
`;

const HeadWrap = styled.header`
  position: sticky;
  top: 0;
  z-index: 6;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 16px;
  background: linear-gradient(
      to bottom,
      color-mix(in srgb, var(--primary) 5%, transparent),
      transparent
    ),
    var(--surface);
  border-bottom: 1px solid var(--border);
  flex-wrap: wrap;

  .lead {
    display: flex;
    align-items: center;
    gap: 9px;
    min-width: 0;
  }

  h1 {
    font-size: 15px;
    font-weight: 800;
    letter-spacing: -0.2px;
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .kicker {
    font-size: 9px;
    font-weight: 700;
    letter-spacing: 1px;
    text-transform: uppercase;
    color: var(--primary);
  }

  p {
    margin-top: 3px;
    font-size: 11.5px;
    color: var(--text-secondary);
    line-height: 1.45;
    max-width: 620px;
    min-width: 0;
  }

  .right {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    justify-content: flex-end;
    min-width: 0;
  }
`;

export function PageHead({ icon: Icon, kicker, title, subtitle, children }) {
  return (
    <HeadWrap>
      <div style={{ minWidth: 0, flex: '1 1 220px' }}>
        <div className="lead">
          {Icon && <Icon size={17} color="var(--primary)" />}
          <div>
            {kicker && <div className="kicker">{kicker}</div>}
            <h1>{title}</h1>
          </div>
        </div>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children && <div className="right">{children}</div>}
    </HeadWrap>
  );
}

export const SubNav = styled.nav`
  display: flex;
  align-items: center;
  gap: 3px;
  padding: 7px 14px;
  background: var(--panel-header);
  border-bottom: 1px solid var(--border);
  overflow-x: auto;
  flex-shrink: 0;
  position: sticky;
  top: 0;
  z-index: 5;

  &::-webkit-scrollbar { height: 0; }
`;

export const SubTab = styled.button`
  height: 26px;
  padding: 0 11px;
  border: 1px solid ${({ $active }) => ($active ? 'var(--primary)' : 'transparent')};
  border-radius: 4px;
  background: ${({ $active }) =>
    $active ? 'color-mix(in srgb, var(--primary) 16%, transparent)' : 'transparent'};
  color: ${({ $active }) => ($active ? 'var(--primary)' : 'var(--text-muted)')};
  font-size: 11px;
  font-weight: ${({ $active }) => ($active ? 700 : 500)};
  white-space: nowrap;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  transition: color 120ms ease, background 120ms ease, border-color 120ms ease;

  svg { width: 12px; height: 12px; }

  &:hover {
    color: var(--text);
    background: var(--surface-light);
  }
`;

export const Body = styled.div`
  flex: 1;
  min-height: 0;
  padding: ${({ $pad }) => $pad || '14px 16px 24px'};
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

export const Grid = styled.div`
  display: grid;
  grid-template-columns: ${({ $cols }) => $cols || 'repeat(auto-fit, minmax(280px, 1fr))'};
  gap: ${({ $gap }) => $gap || '12px'};
  align-items: start;
`;

export const Card = styled.section`
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 6px;
  overflow: hidden;
  min-width: 0;
  transition: border-color 140ms ease;

  ${({ $hover }) => ($hover ? '&:hover { border-color: color-mix(in srgb, var(--primary) 45%, var(--border)); }' : '')}
`;

export const CardHead = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--border);
  background: var(--panel-header);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.6px;
  text-transform: uppercase;
  color: var(--text-muted);

  .h {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    min-width: 0;
  }

  svg { width: 12px; height: 12px; }
`;

export const CardBody = styled.div`
  padding: ${({ $pad }) => $pad || '12px'};
  min-width: 0;
`;

export const Chip = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 21px;
  padding: 0 7px;
  border-radius: 3px;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.3px;
  border: 1px solid
    ${({ $tone }) =>
      $tone === 'up'
        ? 'color-mix(in srgb, var(--buy) 45%, transparent)'
        : $tone === 'down'
        ? 'color-mix(in srgb, var(--sell) 45%, transparent)'
        : $tone === 'warn'
        ? 'color-mix(in srgb, var(--warning) 45%, transparent)'
        : $tone === 'primary'
        ? 'color-mix(in srgb, var(--primary) 45%, transparent)'
        : 'var(--border)'};
  color: ${({ $tone }) =>
    $tone === 'up'
      ? 'var(--buy)'
      : $tone === 'down'
      ? 'var(--sell)'
      : $tone === 'warn'
      ? 'var(--warning)'
      : $tone === 'primary'
      ? 'var(--primary)'
      : 'var(--text-muted)'};
  background: ${({ $tone }) =>
    $tone && $tone !== 'muted'
      ? `color-mix(in srgb, ${
          $tone === 'up'
            ? 'var(--buy)'
            : $tone === 'down'
            ? 'var(--sell)'
            : $tone === 'warn'
            ? 'var(--warning)'
            : 'var(--primary)'
        } 10%, transparent)`
      : 'transparent'};

  svg { width: 11px; height: 11px; }
`;

export const GhostBtn = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 26px;
  padding: 0 10px;
  border: 1px solid ${({ $active }) => ($active ? 'var(--primary)' : 'var(--border)')};
  border-radius: 4px;
  background: ${({ $active }) =>
    $active ? 'color-mix(in srgb, var(--primary) 14%, transparent)' : 'transparent'};
  color: ${({ $active }) => ($active ? 'var(--primary)' : 'var(--text-secondary)')};
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  transition: color 120ms ease, border-color 120ms ease, background 120ms ease;

  svg { width: 12px; height: 12px; }

  &:hover {
    color: var(--text);
    border-color: var(--primary);
  }

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
`;

const TileWrap = styled.div`
  border: 1px solid var(--border);
  border-radius: 5px;
  background: var(--surface);
  padding: 10px 12px;
  min-width: 0;

  .k {
    font-size: 9px;
    font-weight: 700;
    letter-spacing: 0.7px;
    text-transform: uppercase;
    color: var(--text-muted);
  }
  .v {
    margin-top: 3px;
    font-size: 18px;
    font-weight: 800;
    font-family: var(--font-family-mono);
    letter-spacing: -0.4px;
    color: ${({ $tone }) =>
      $tone === 'up' ? 'var(--buy)' : $tone === 'down' ? 'var(--sell)' : $tone === 'warn' ? 'var(--warning)' : 'var(--text)'};
  }
  .h {
    margin-top: 3px;
    font-size: 10.5px;
    color: var(--text-muted);
    line-height: 1.4;
  }
`;

export function Tile({ label, value, hint, tone, title }) {
  return (
    <TileWrap $tone={tone} title={title}>
      <div className="k">{label}</div>
      <div className="v">{value}</div>
      {hint && <div className="h">{hint}</div>}
    </TileWrap>
  );
}

export const Empty = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: ${({ $minH }) => $minH || '160px'};
  padding: 22px;
  text-align: center;
  color: var(--text-muted);
  font-size: 11.5px;
  line-height: 1.5;

  strong {
    color: var(--text-secondary);
    font-size: 12.5px;
  }
`;

export const Note = styled.p`
  font-size: 10.5px;
  color: var(--text-muted);
  line-height: 1.5;
  display: flex;
  align-items: flex-start;
  gap: 6px;

  svg { width: 12px; height: 12px; flex-shrink: 0; margin-top: 1px; }
`;

export const fmtPrice = (p) => {
  const n = Number(p);
  if (!Number.isFinite(n)) return '—';
  if (n >= 1000) return n.toLocaleString(undefined, { maximumFractionDigits: 0 });
  if (n >= 10) return n.toFixed(2);
  return n.toFixed(4);
};

export const fmtPct = (n) => {
  const v = Number(n);
  if (!Number.isFinite(v)) return '—';
  return `${v >= 0 ? '+' : ''}${v.toFixed(2)}%`;
};
