import React, { useEffect, useRef, useState } from 'react';
import styled, { keyframes, css } from 'styled-components';

const flashUp = keyframes`
  0% { background-color: color-mix(in srgb, var(--buy) 35%, transparent); }
  100% { background-color: transparent; }
`;

const flashDown = keyframes`
  0% { background-color: color-mix(in srgb, var(--sell) 35%, transparent); }
  100% { background-color: transparent; }
`;

const Num = styled.span`
  display: inline-block;
  font-family: var(--font-family-mono);
  font-variant-numeric: tabular-nums;
  font-weight: ${({ $weight }) => $weight || 600};
  font-size: inherit;
  line-height: 1.2;
  padding: 0 3px;
  border-radius: 2px;
  color: ${({ $tone, $color }) =>
    $color ||
    ($tone === 'up' ? 'var(--buy)' : $tone === 'down' ? 'var(--sell)' : 'inherit')};
  ${({ $flash }) =>
    $flash === 'up'
      ? css`
          animation: ${flashUp} 0.7s ease;
        `
      : $flash === 'down'
      ? css`
          animation: ${flashDown} 0.7s ease;
        `
      : ''}

  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`;

/**
 * Mono price that flashes green/red when the numeric value changes.
 */
export default function PriceFlash({
  value,
  format,
  tone,
  color,
  weight,
  className,
  title,
}) {
  const prev = useRef(null);
  const [flash, setFlash] = useState(null);

  useEffect(() => {
    const n = Number(value);
    if (!Number.isFinite(n)) {
      prev.current = null;
      return undefined;
    }
    if (prev.current != null && n !== prev.current) {
      setFlash(n > prev.current ? 'up' : 'down');
      const id = setTimeout(() => setFlash(null), 700);
      prev.current = n;
      return () => clearTimeout(id);
    }
    prev.current = n;
    return undefined;
  }, [value]);

  let text = '—';
  if (value != null && value !== '') {
    if (typeof format === 'function') text = format(value);
    else if (Number.isFinite(Number(value))) {
      const n = Number(value);
      text = n.toLocaleString(undefined, {
        minimumFractionDigits: n < 10 ? 4 : 2,
        maximumFractionDigits: n < 10 ? 4 : 2,
      });
    } else text = String(value);
  }

  return (
    <Num
      className={className}
      $flash={flash}
      $tone={tone}
      $color={color}
      $weight={weight}
      title={title}
    >
      {text}
    </Num>
  );
}
