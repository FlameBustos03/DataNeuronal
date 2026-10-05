import React, { useEffect, useRef } from 'react';
import {
  clipStory,
  storyLabel,
  symbolBase,
  relatedTape,
  hostPortrait,
  seedFrom,
} from '../../utils/clipVisual';

const BUY = '#089981';
const SELL = '#F23645';
const BLUE = '#2962FF';
const BG = '#0B0E11';
const GRID = 'rgba(42, 46, 57, 0.85)';
const TXT = '#D1D4DC';
const MUTED = '#787B86';

function rng(seed) {
  let a = seed || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildCandles(seed, count, story, base) {
  const r = rng(seed);
  const bars = [];
  let px = base;
  const bias =
    story === 'breakout' ? 0.16 : story === 'flush' ? -0.18 : story === 'squeeze' ? 0.1 : story === 'fade' ? 0.04 : 0;
  const volAmp = story === 'flush' || story === 'breakout' ? 2.6 : story === 'grind' ? 0.7 : 1.4;
  for (let i = 0; i < count; i += 1) {
    let drift = (r() - 0.48 + bias) * volAmp * (base * 0.0045);
    if (story === 'fade' && i > count * 0.62) drift -= base * 0.003;
    if (story === 'breakout' && i > count * 0.55) drift += base * 0.0024;
    if (story === 'flush' && i > count * 0.4 && i < count * 0.7) drift -= base * 0.004;
    const open = px;
    const close = Math.max(base * 0.2, open + drift);
    const wick = Math.abs(drift) * (0.4 + r());
    const high = Math.max(open, close) + wick;
    const low = Math.min(open, close) - wick;
    const vol = (story === 'flush' && i > count * 0.45 ? 1.1 : 0.35) + r() * 0.85;
    bars.push({ open, close, high, low, vol, up: close >= open });
    px = close;
  }
  return bars;
}

function fmtPx(n) {
  if (!Number.isFinite(n)) return '—';
  if (n >= 1000) return n.toLocaleString(undefined, { maximumFractionDigits: 0 });
  if (n >= 100) return n.toFixed(2);
  return n.toFixed(4);
}

function roundRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawPip(ctx, { img, x, y, w, h, elapsed, name, role, talking }) {
  const bob = talking ? Math.sin(elapsed * 7.2) * 1.4 : 0;
  const py = y + bob;
  ctx.save();
  roundRect(ctx, x, py, w, h, 6);
  ctx.fillStyle = '#07090c';
  ctx.fill();
  ctx.clip();
  if (img && img.complete && img.naturalWidth) {
    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    const scale = Math.max(w / iw, h / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    ctx.drawImage(img, x + (w - dw) / 2, py + (h - dh) / 2 - 8, dw, dh);
  } else {
    ctx.fillStyle = '#131722';
    ctx.fillRect(x, py, w, h);
  }
  ctx.restore();

  ctx.save();
  roundRect(ctx, x, py, w, h, 6);
  ctx.strokeStyle = BLUE;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = SELL;
  ctx.fillRect(x + 6, py + 6, 6, 6);
  ctx.fillStyle = '#fff';
  ctx.font = '800 8px IBM Plex Sans, sans-serif';
  ctx.fillText('ON MIC', x + 16, py + 13);

  ctx.fillStyle = 'rgba(11,14,17,0.88)';
  ctx.fillRect(x, py + h - 28, w, 28);
  ctx.fillStyle = MUTED;
  ctx.font = '700 8px IBM Plex Sans, sans-serif';
  ctx.fillText(role, x + 8, py + h - 16);
  ctx.fillStyle = TXT;
  ctx.font = '800 11px IBM Plex Sans, sans-serif';
  const short = String(name || 'Host').replace(/^QNV\s+/i, '');
  ctx.fillText(short.slice(0, 22), x + 8, py + h - 5);
}

/**
 * Highlight único por clip: régimen + símbolo + host en PIP explicando.
 */
export default function TradingClipStage({ clip, durationSec = 15, playing = true }) {
  const canvasRef = useRef(null);
  const rafRef = useRef(0);
  const startRef = useRef(0);
  const playingRef = useRef(playing);
  playingRef.current = playing;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const cap = Math.max(1, Number(durationSec) || 15);
    const story = clipStory(clip);
    const symbol = clip?.symbol || 'ES';
    const base = symbolBase(symbol);
    const bars = buildCandles(seedFrom(`${clip?.id || ''}:${symbol}:${story}`), 46, story, base);
    const title = clip?.title || 'Desk highlight';
    const host = clip?.host || 'QNV Desk';
    const kindTag = clip?.kind === 'news' ? 'NEWS DESK' : clip?.kind === 'education' ? 'EDU DESK' : 'TRADER LIVE';
    const label = storyLabel(story, clip?.kind);
    const last = bars[bars.length - 1];
    const first = bars[0];
    const chg = ((last.close - first.open) / first.open) * 100;
    const tapeSyms = relatedTape(symbol);
    const tape = tapeSyms.map((s) => {
      const n = ((seedFrom(s + (clip?.id || '')) % 180) - 80) / 20;
      return `${s} ${n >= 0 ? '+' : ''}${n.toFixed(2)}%`;
    });
    const portrait = hostPortrait(clip);
    const role = clip?.kind === 'news' ? 'ANCHOR' : clip?.kind === 'education' ? 'EDU' : 'HOST';

    let alive = true;
    startRef.current = Date.now();
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

    const img = new Image();
    img.decoding = 'async';
    let imgReady = false;
    img.onload = () => {
      imgReady = true;
      if (alive && reduce) paint();
    };
    img.onerror = () => {
      imgReady = false;
    };

    const paint = () => {
      if (!alive) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth || 640;
      const h = canvas.clientHeight || 360;
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = BG;
      ctx.fillRect(0, 0, w, h);

      const elapsed = Math.min(cap, (Date.now() - startRef.current) / 1000);
      const progress = reduce ? 1 : Math.min(1, elapsed / cap);
      const visible = Math.max(10, Math.floor(10 + (bars.length - 10) * progress));

      ctx.fillStyle = clip?.kind === 'news' ? SELL : BLUE;
      ctx.fillRect(0, 0, 3, h);

      ctx.fillStyle = '#131722';
      ctx.fillRect(0, 0, w, 28);
      ctx.fillStyle = MUTED;
      ctx.font = '700 10px IBM Plex Sans, sans-serif';
      ctx.fillText('QNV  ·  MARKET CLIP', 12, 18);
      ctx.fillStyle = clip?.kind === 'news' ? SELL : BLUE;
      ctx.fillText(kindTag, 148, 18);
      ctx.fillStyle = TXT;
      ctx.font = '800 12px IBM Plex Mono, monospace';
      ctx.fillText(symbol, w - 188, 18);
      ctx.fillStyle = chg >= 0 ? BUY : SELL;
      ctx.fillText(`${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%`, w - 88, 18);

      const padL = 12;
      const padR = 12;
      const top = 40;
      const bot = h - 72;
      const volH = 26;
      const candleH = bot - top - volH - 8;
      const shown = bars.slice(0, visible);
      let mn = Infinity;
      let mx = -Infinity;
      shown.forEach((b) => {
        mn = Math.min(mn, b.low);
        mx = Math.max(mx, b.high);
      });
      const span = Math.max(base * 0.002, mx - mn);
      const yOf = (px) => top + ((mx - px) / span) * candleH;
      const gap = 2;
      const cw = Math.max(3, (w - padL - padR) / shown.length - gap);

      ctx.strokeStyle = GRID;
      ctx.lineWidth = 1;
      for (let g = 0; g < 4; g += 1) {
        const y = top + (candleH / 3) * g;
        ctx.beginPath();
        ctx.moveTo(padL, y);
        ctx.lineTo(w - padR, y);
        ctx.stroke();
      }

      if (story === 'fade' || story === 'breakout') {
        const lvl = shown[Math.floor(shown.length * 0.55)]?.high || mx;
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = story === 'fade' ? SELL : BUY;
        ctx.beginPath();
        ctx.moveTo(padL, yOf(lvl));
        ctx.lineTo(w - padR, yOf(lvl));
        ctx.stroke();
        ctx.setLineDash([]);
      }

      shown.forEach((b, i) => {
        const x = padL + i * (cw + gap) + cw / 2;
        const color = b.up ? BUY : SELL;
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.moveTo(x, yOf(b.high));
        ctx.lineTo(x, yOf(b.low));
        ctx.stroke();
        const bodyTop = yOf(Math.max(b.open, b.close));
        const bodyBot = yOf(Math.min(b.open, b.close));
        ctx.fillStyle = color;
        ctx.fillRect(x - cw / 2, bodyTop, cw, Math.max(1.5, bodyBot - bodyTop));
        const vh = b.vol * volH;
        ctx.globalAlpha = 0.45;
        ctx.fillRect(x - cw / 2, bot - vh, cw, vh);
        ctx.globalAlpha = 1;
      });

      ctx.fillStyle = TXT;
      ctx.font = '800 20px IBM Plex Mono, monospace';
      ctx.fillText(fmtPx(last.close), padL, top + 20);
      ctx.fillStyle = chg >= 0 ? BUY : SELL;
      ctx.font = '700 11px IBM Plex Sans, sans-serif';
      ctx.fillText(label, padL + 4, top + 38);

      const pipW = Math.round(Math.min(168, w * 0.28));
      const pipH = Math.round(pipW * 1.22);
      const pipX = w - pipW - 10;
      const pipY = Math.max(36, bot - pipH - 6);
      drawPip(ctx, {
        img: imgReady ? img : null,
        x: pipX,
        y: pipY,
        w: pipW,
        h: pipH,
        elapsed,
        name: host,
        role,
        talking: playingRef.current && progress < 1 && !reduce,
      });

      ctx.fillStyle = 'rgba(11, 14, 17, 0.88)';
      ctx.fillRect(0, h - 64, w, 64);
      ctx.fillStyle = clip?.kind === 'news' ? SELL : BLUE;
      ctx.fillRect(0, h - 64, w, 2);

      ctx.fillStyle = MUTED;
      ctx.font = '700 9px IBM Plex Sans, sans-serif';
      ctx.fillText(`${host.toUpperCase()}  ·  EXPLICANDO`, 12, h - 46);
      ctx.fillStyle = TXT;
      ctx.font = '800 14px IBM Plex Sans, sans-serif';
      const maxW = w - pipW - 28;
      let line = title;
      if (ctx.measureText(line).width > maxW) {
        while (line.length > 8 && ctx.measureText(`${line}…`).width > maxW) line = line.slice(0, -1);
        line = `${line}…`;
      }
      ctx.fillText(line, 12, h - 26);

      const shift = reduce ? 0 : (elapsed * 38) % 380;
      ctx.fillStyle = MUTED;
      ctx.font = '600 10px IBM Plex Mono, monospace';
      ctx.fillText(tape.join('   ·   '), 12 - shift, h - 8);

      ctx.fillStyle = 'rgba(41, 98, 255, 0.35)';
      ctx.fillRect(0, h - 3, w, 3);
      ctx.fillStyle = BLUE;
      ctx.fillRect(0, h - 3, w * progress, 3);

      if (playingRef.current && progress < 1 && !reduce) {
        rafRef.current = requestAnimationFrame(paint);
      }
    };

    img.src = portrait.src;
    paint();
    return () => {
      alive = false;
      img.onload = null;
      img.onerror = null;
      img.src = '';
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
    // clip fields listed above — do not depend on the object (store snapshots clone it every chat tick)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clip?.id, clip?.symbol, clip?.title, clip?.host, clip?.hostEmail, clip?.kind, durationSec]);

  return <canvas ref={canvasRef} aria-label="Trading highlight clip" />;
}
