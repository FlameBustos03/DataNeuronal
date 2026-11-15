import React, { useEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import { formatLocalTime } from '../../utils/localTime';
import { useThemeContext } from '../../context/ThemeContext';

const Wrap = styled.div`
  position: relative;
  flex: 1;
  min-width: 0;
  min-height: 0;
  background: var(--background);
  overflow: hidden;
`;

const Host = styled.canvas`
  width: 100%;
  height: 100%;
  display: block;
  cursor: ${({ $drag }) => ($drag ? 'grabbing' : 'crosshair')};
`;

const Hud = styled.div`
  position: absolute;
  top: 8px;
  left: 10px;
  z-index: 3;
  pointer-events: none;
  font-family: var(--font-family-mono);
  font-size: 11px;
  color: var(--text);

  .muted { color: var(--text-muted); }
`;

function flowPaint(isDark) {
  if (isDark) {
    return {
      bg: '#131722',
      grid: 'rgba(42,46,57,0.9)',
      axis: '#D1D4DC',
      highlight: 'rgba(255,255,255,0.4)',
      badgeText: '#ffffff',
    };
  }
  return {
    bg: '#FFFFFF',
    grid: 'rgba(214,218,227,0.95)',
    axis: '#131722',
    highlight: 'rgba(19,23,34,0.28)',
    badgeText: '#ffffff',
  };
}

function heatColor(t) {
  const x = Math.max(0, Math.min(1, t));
  if (x < 0.35) {
    const k = x / 0.35;
    return `rgba(${20 + k * 20}, ${40 + k * 50}, ${90 + k * 80}, ${0.18 + k * 0.35})`;
  }
  if (x < 0.7) {
    const k = (x - 0.35) / 0.35;
    return `rgba(${40 + k * 180}, ${90 + k * 70}, ${40 - k * 20}, ${0.45 + k * 0.25})`;
  }
  const k = (x - 0.7) / 0.3;
  return `rgba(${220 + k * 35}, ${140 - k * 90}, ${30}, ${0.7 + k * 0.25})`;
}

export default function FlowCanvas({
  columns = [],
  trades = [],
  last,
  bid,
  ask,
  working = [],
  highlightPrice,
  showHeat = true,
  showBubbles = true,
  onPickPrice,
}) {
  const hostRef = useRef(null);
  const drag = useRef(null);
  const view = useRef({ zoom: 1, pan: 0, yOff: 0 });
  const [hud, setHud] = useState(null);
  const [dragging, setDragging] = useState(false);
  const { isDark } = useThemeContext();
  const paintRef = useRef(flowPaint(isDark));
  paintRef.current = flowPaint(isDark);

  useEffect(() => {
    const canvas = hostRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    let raf;
    let running = true;

    const draw = () => {
      if (!running) return;
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const paint = paintRef.current;
      ctx.fillStyle = paint.bg;
      ctx.fillRect(0, 0, w, h);

      const padR = 58;
      const padB = 22;
      const plotW = Math.max(40, w - padR);
      const plotH = Math.max(40, h - padB);
      const vis = Math.max(24, Math.round(70 / view.current.zoom));
      const start = Math.max(0, columns.length - vis - view.current.pan);
      const slice = columns.slice(start, start + vis);
      const recentT = trades.slice(-180);

      const prices = [];
      slice.forEach((c) => c.heat.forEach((lv) => prices.push(lv.p)));
      recentT.forEach((t) => prices.push(t.p));
      if (last) prices.push(last);
      if (bid) prices.push(bid);
      if (ask) prices.push(ask);
      let minP = prices.length ? Math.min(...prices) : 0;
      let maxP = prices.length ? Math.max(...prices) : 1;
      if (maxP <= minP) maxP = minP + 1;
      const pad = (maxP - minP) * 0.08;
      minP -= pad;
      maxP += pad;
      minP += view.current.yOff * (maxP - minP) * 0.002;
      maxP += view.current.yOff * (maxP - minP) * 0.002;

      const yOf = (p) => plotH * (1 - (p - minP) / (maxP - minP));
      const colW = plotW / Math.max(slice.length, 1);

      let maxQ = 0.0001;
      slice.forEach((c) => c.heat.forEach((lv) => { if (lv.q > maxQ) maxQ = lv.q; }));

      if (showHeat && slice.length) {
        slice.forEach((col, i) => {
          const x = i * colW;
          col.heat.forEach((lv) => {
            const y = yOf(lv.p);
            const inten = Math.pow(lv.q / maxQ, 0.45);
            const band = Math.max(1.2, plotH / 90);
            ctx.fillStyle = heatColor(inten);
            ctx.fillRect(x, y - band / 2, Math.max(1.2, colW + 0.4), band);
          });
        });
      }

      ctx.strokeStyle = paint.grid;
      ctx.lineWidth = 1;
      for (let i = 1; i < 6; i++) {
        const y = (plotH / 6) * i;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(plotW, y);
        ctx.stroke();
      }

      if (showBubbles) {
        recentT.forEach((tr) => {
          if (!slice.length) return;
          const t0 = slice[0].t;
          const t1 = slice[slice.length - 1].t || t0 + 1;
          const x = ((tr.t - t0) / Math.max(1, t1 - t0)) * plotW;
          if (x < -8 || x > plotW + 8) return;
          const y = yOf(tr.p);
          const r = Math.max(3.8, Math.min(17, 3.4 + Math.sqrt(Math.max(tr.q, 0)) * 2.35));
          const zoomK = Math.max(0.9, Math.min(1.2, view.current.zoom));
          const rad = r * zoomK;
          ctx.beginPath();
          ctx.fillStyle = tr.buy ? 'rgba(38,166,154,0.88)' : 'rgba(239,83,80,0.88)';
          ctx.arc(x, y, rad, 0, Math.PI * 2);
          ctx.fill();
          ctx.lineWidth = 1.25;
          ctx.strokeStyle = tr.buy ? 'rgba(180,255,230,0.55)' : 'rgba(255,190,196,0.5)';
          ctx.stroke();
        });
      }

      if (Number.isFinite(last)) {
        const y = yOf(last);
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = '#2962FF';
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(plotW, y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#2962FF';
        ctx.fillRect(plotW, y - 8, padR, 16);
        ctx.fillStyle = paint.badgeText;
        ctx.font = '10px IBM Plex Mono, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(last >= 100 ? last.toFixed(1) : last.toFixed(last >= 10 ? 2 : 4), plotW + padR / 2, y + 3);
      }

      (working || []).forEach((o) => {
        const px = o.limitPrice || o.stopPrice;
        if (!px) return;
        const y = yOf(px);
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = o.side === 'BUY' ? '#26A69A' : '#EF5350';
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(plotW, y);
        ctx.stroke();
        ctx.setLineDash([]);
      });

      if (Number.isFinite(highlightPrice)) {
        const y = yOf(highlightPrice);
        ctx.strokeStyle = paint.highlight;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(plotW, y);
        ctx.stroke();
      }

      ctx.fillStyle = paint.axis;
      ctx.font = '10px IBM Plex Mono, monospace';
      ctx.textAlign = 'left';
      for (let i = 0; i <= 5; i++) {
        const p = minP + ((maxP - minP) * (5 - i)) / 5;
        const y = (plotH / 5) * i;
        ctx.fillText(p >= 100 ? p.toFixed(1) : p.toFixed(p >= 10 ? 2 : 4), plotW + 4, y + 10);
      }

      if (slice.length) {
        ctx.textAlign = 'left';
        ctx.fillText(formatLocalTime(slice[0].t), 6, h - 6);
        ctx.textAlign = 'right';
        ctx.fillText(formatLocalTime(slice[slice.length - 1].t), plotW - 4, h - 6);
      }

      canvas._map = { minP, maxP, plotW, plotH, slice };
      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    const onWheel = (e) => {
      e.preventDefault();
      view.current.zoom = Math.min(4, Math.max(0.45, view.current.zoom * (e.deltaY > 0 ? 0.88 : 1.14)));
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      running = false;
      cancelAnimationFrame(raf);
      canvas.removeEventListener('wheel', onWheel);
    };
  }, [columns, trades, last, bid, ask, working, highlightPrice, showHeat, showBubbles, isDark]);

  const toPrice = (ev) => {
    const canvas = hostRef.current;
    const map = canvas?._map;
    if (!map) return null;
    const rect = canvas.getBoundingClientRect();
    const y = ev.clientY - rect.top;
    const { minP, maxP, plotH } = map;
    return minP + (1 - y / plotH) * (maxP - minP);
  };

  return (
    <Wrap>
      <Host
        ref={hostRef}
        $drag={dragging}
        onPointerDown={(e) => {
          drag.current = { x: e.clientX, y: e.clientY, pan: view.current.pan, yOff: view.current.yOff };
          setDragging(true);
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const p = toPrice(e);
          if (p != null) {
            setHud({
              price: p,
              bid,
              ask,
              time: formatLocalTime(new Date()),
            });
          }
          if (!drag.current) return;
          const dx = e.clientX - drag.current.x;
          const dy = e.clientY - drag.current.y;
          if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
            view.current.pan = Math.max(0, drag.current.pan - Math.round(dx / 8));
            view.current.yOff = drag.current.yOff + dy;
          }
        }}
        onPointerUp={(e) => {
          const moved = drag.current && (Math.abs(e.clientX - drag.current.x) > 5 || Math.abs(e.clientY - drag.current.y) > 5);
          drag.current = null;
          setDragging(false);
          if (!moved) {
            const p = toPrice(e);
            if (p != null) onPickPrice?.(p);
          }
        }}
      />
      {hud && (
        <Hud>
          <span className="muted">PX</span> {hud.price >= 10 ? hud.price.toFixed(2) : hud.price.toFixed(4)}
          {'  '}
          <span className="muted">BID</span> {hud.bid != null ? hud.bid : '—'}
          {'  '}
          <span className="muted">ASK</span> {hud.ask != null ? hud.ask : '—'}
          {'  '}
          <span className="muted">{hud.time}</span>
        </Hud>
      )}
    </Wrap>
  );
}
