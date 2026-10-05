import React, { useEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import { X, CandlestickChart } from 'lucide-react';
import { Chip, GhostBtn, Note } from '../common/PageShell';
import { CLIP_MAX_SEC, fmtClipDuration, IS_DEMO_STREAM } from '../../utils/streamStore';
import TradingClipStage from './TradingClipStage';

const Backdrop = styled.div`
  position: fixed;
  inset: 0;
  z-index: 90;
  background: rgba(0, 0, 0, 0.62);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
`;

const Sheet = styled.div`
  width: min(720px, 100%);
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 8px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
`;

const Head = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 14px;
  border-bottom: 1px solid var(--border);

  h2 {
    font-size: 14px;
    font-weight: 800;
  }
  .sub {
    margin-top: 3px;
    font-size: 11px;
    color: var(--text-secondary);
  }
`;

const Stage = styled.div`
  position: relative;
  aspect-ratio: 16 / 9;
  background: #0B0E11;

  canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    display: block;
  }
`;

const Hud = styled.div`
  position: absolute;
  z-index: 3;
  left: 10px;
  bottom: 10px;
  display: flex;
  gap: 6px;
  align-items: center;
  pointer-events: none;
`;

const Foot = styled.div`
  padding: 10px 14px 12px;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
`;

/**
 * In-app clip player. Desk candlestick highlight — never stock footage.
 * Hard-stops at min(clip.durationSec, 30).
 */
export default function ClipPlayer({ clip, onClose, onOpenChart }) {
  const wallRef = useRef(0);
  const [remain, setRemain] = useState(clip?.durationSec || 0);
  const [playing, setPlaying] = useState(true);
  const cap = Math.min(CLIP_MAX_SEC, Math.max(1, Number(clip?.durationSec) || 5));

  useEffect(() => {
    wallRef.current = Date.now();
    setRemain(cap);
    setPlaying(true);
    const id = setInterval(() => {
      const gone = (Date.now() - wallRef.current) / 1000;
      const left = Math.max(0, cap - gone);
      setRemain(left);
      if (gone >= cap) setPlaying(false);
    }, 200);
    return () => clearInterval(id);
  }, [clip?.id, cap]);

  if (!clip) return null;

  return (
    <Backdrop role="dialog" aria-modal="true" aria-labelledby="clip-title" onClick={onClose}>
      <Sheet onClick={(e) => e.stopPropagation()}>
        <Head>
          <div>
            <h2 id="clip-title">{clip.title}</h2>
            <div className="sub">
              {clip.host} · {clip.streamTitle}
              {clip.symbol ? ` · ${clip.symbol}` : ''}
            </div>
          </div>
          <GhostBtn type="button" onClick={onClose} aria-label="Cerrar clip">
            <X />
          </GhostBtn>
        </Head>
        <Stage>
          <TradingClipStage clip={clip} durationSec={cap} playing={playing} />
          <Hud>
            <Chip $tone="warn">{IS_DEMO_STREAM || clip.demo ? 'DEMO' : 'CLIP'}</Chip>
            <Chip>{fmtClipDuration(Math.ceil(remain))}</Chip>
          </Hud>
        </Stage>
        <Foot>
          {(clip.tags || []).map((t) => (
            <Chip key={t}>{t}</Chip>
          ))}
          {clip.symbol && onOpenChart && (
            <GhostBtn type="button" onClick={() => onOpenChart(clip.symbol)}>
              <CandlestickChart /> {clip.symbol} en Chart
            </GhostBtn>
          )}
          <Note style={{ margin: 0 }}>
            Highlight de mesa QNV (velas + tape). Tope {CLIP_MAX_SEC}s. No es el encoder del live.
          </Note>
        </Foot>
      </Sheet>
    </Backdrop>
  );
}
