import React, { useEffect, useRef } from 'react';
import styled from 'styled-components';

const Wrap = styled.div`
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 9;
  background: #07090c;
  overflow: hidden;
  min-height: 0;

  canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    display: block;
  }
`;

const Overlay = styled.div`
  position: absolute;
  inset: 0;
  z-index: 1;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  padding: 14px 16px 16px;
  pointer-events: none;
  background: linear-gradient(to top, rgba(7, 9, 12, 0.88) 0%, rgba(7, 9, 12, 0.15) 48%, transparent 70%);
`;

const Kicker = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 1.2px;
  text-transform: uppercase;
  color: var(--primary);
  margin-bottom: 6px;

  .urg {
    color: ${({ $urg }) =>
      $urg === 'BREAKING' ? 'var(--sell)' : $urg === 'RATES' || $urg === 'CPI' ? 'var(--warning)' : 'var(--primary)'};
    border: 1px solid currentColor;
    padding: 1px 6px;
    border-radius: 2px;
  }
`;

const Headline = styled.h2`
  margin: 0;
  font-size: clamp(16px, 2.4vw, 26px);
  font-weight: 800;
  letter-spacing: -0.4px;
  line-height: 1.2;
  color: var(--text);
  max-width: 92%;
`;

const Impact = styled.p`
  margin: 6px 0 0;
  font-size: 12px;
  color: var(--text-secondary);
  line-height: 1.45;
  max-width: 78%;
`;

const Tickers = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
  pointer-events: auto;
`;

const Tick = styled.button`
  height: 22px;
  padding: 0 8px;
  border: 1px solid color-mix(in srgb, var(--primary) 40%, var(--border));
  border-radius: 3px;
  background: color-mix(in srgb, var(--primary) 12%, transparent);
  color: var(--primary);
  font-size: 10px;
  font-weight: 800;
  font-family: var(--font-family-mono);
  cursor: pointer;

  &:hover {
    background: color-mix(in srgb, var(--primary) 22%, transparent);
  }
`;

const Watermark = styled.span`
  position: absolute;
  top: 10px;
  right: 12px;
  z-index: 2;
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 1.4px;
  color: color-mix(in srgb, var(--warning) 80%, var(--text));
  pointer-events: none;
`;

const Brand = styled.span`
  position: absolute;
  top: 10px;
  left: 12px;
  z-index: 2;
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 1.1px;
  text-transform: uppercase;
  color: var(--text-muted);
  pointer-events: none;
`;

/**
 * Simulated news-desk frame. Not a real encoder output.
 * Canvas is decorative; copy stays in the DOM for a11y.
 */
export default function BroadcastStage({ stream, onPickSymbol }) {
  const canvasRef = useRef(null);
  const rafRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    let alive = true;

    const draw = (t) => {
      if (!alive) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth || 640;
      const h = canvas.clientHeight || 360;
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#07090c';
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = 'rgba(41, 98, 255, 0.12)';
      ctx.lineWidth = 1;
      for (let x = 0; x < w; x += 28) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y < h; y += 28) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      const pulse = reduce ? 0.35 : 0.22 + 0.18 * Math.sin(t / 420);
      ctx.fillStyle = `rgba(41, 98, 255, ${pulse})`;
      ctx.fillRect(0, 0, 4, h);
      ctx.fillStyle = stream?.kind === 'news' ? `rgba(242, 54, 69, ${0.35 + pulse})` : `rgba(8, 153, 129, ${0.3 + pulse})`;
      ctx.fillRect(0, 0, w, 3);

      ctx.fillStyle = 'rgba(209, 212, 220, 0.06)';
      for (let i = 0; i < 6; i += 1) {
        const y = 48 + i * 18 + (reduce ? 0 : Math.sin(t / 700 + i) * 2);
        ctx.fillRect(18, y, 90 + (i % 3) * 40, 8);
      }

      if (!reduce) rafRef.current = requestAnimationFrame(draw);
    };

    draw(0);
    return () => {
      alive = false;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [stream?.id, stream?.kind]);

  return (
    <Wrap aria-label="Market broadcast stage">
      <canvas ref={canvasRef} />
      <Brand>QNV · Market Broadcast</Brand>
      <Watermark>DEMO LIVE</Watermark>
      <Overlay>
        <Kicker $urg={stream?.urgency || ''}>
          {stream?.urgency ? <span className="urg">{stream.urgency}</span> : null}
          <span>{stream?.host || 'Desk'}</span>
        </Kicker>
        <Headline>{stream?.headline || stream?.title || 'Live desk'}</Headline>
        {stream?.impact ? <Impact>{stream.impact}</Impact> : null}
        <Tickers>
          {(stream?.symbols || []).map((sym) => (
            <Tick key={sym} type="button" onClick={() => onPickSymbol?.(sym)}>
              {sym}
            </Tick>
          ))}
        </Tickers>
      </Overlay>
    </Wrap>
  );
}
