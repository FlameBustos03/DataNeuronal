import React from 'react';
import styled from 'styled-components';
import { Play, RefreshCw } from 'lucide-react';
import { Chip, GhostBtn, Empty } from '../common/PageShell';
import { fmtClipDuration, retryClip, IS_DEMO_STREAM } from '../../utils/streamStore';
import { hostPortrait, clipStory } from '../../utils/clipVisual';

const Rail = styled.div`
  display: flex;
  gap: 10px;
  overflow-x: auto;
  padding-bottom: 4px;
  scroll-snap-type: x mandatory;
  &::-webkit-scrollbar { height: 4px; }
`;

const Card = styled.button`
  flex: 0 0 min(220px, 78vw);
  scroll-snap-align: start;
  text-align: left;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--surface);
  padding: 0;
  cursor: pointer;
  overflow: hidden;
  min-width: 0;

  &:hover { border-color: var(--primary); }
  &:disabled { cursor: default; opacity: 0.85; }

  .thumb {
    height: 88px;
    background: #0B0E11;
    padding: 8px 10px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    position: relative;
    overflow: hidden;
  }
  .candles {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: flex-end;
    gap: 3px;
    padding: 28px 10px 8px;
    opacity: 0.9;
    pointer-events: none;
  }
  .candles i {
    flex: 1;
    border-radius: 1px;
    min-height: 10px;
  }
  .candles i.up { background: #089981; }
  .candles i.dn { background: #F23645; }
  .pip {
    position: absolute;
    right: 8px;
    bottom: 8px;
    width: 36px;
    height: 44px;
    border-radius: 4px;
    border: 1px solid #2962FF;
    background: #131722 center/cover no-repeat;
    z-index: 2;
    box-shadow: 0 0 0 1px rgba(0,0,0,0.4);
  }
  .title {
    font-size: 12.5px;
    font-weight: 800;
    color: var(--text);
    line-height: 1.25;
  }
  .foot {
    padding: 8px 10px 10px;
    font-size: 11px;
    color: var(--text-secondary);
    display: flex;
    justify-content: space-between;
    gap: 6px;
    align-items: center;
  }
`;

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 10px;
`;

function statusTone(status) {
  if (status === 'ready') return 'up';
  if (status === 'failed') return 'down';
  return 'warn';
}

function candlePattern(id, story) {
  const s = String(id || 'x');
  const bias = story === 'flush' || story === 'fade' ? 1 : 0;
  return Array.from({ length: 14 }, (_, i) => {
    const n = s.charCodeAt(i % s.length) + i * 7;
    return { up: (n + bias) % 3 !== 0, h: 16 + (n % 52) };
  });
}

function ClipCard({ clip, onPlay }) {
  const ready = clip.status === 'ready';
  const story = clipStory(clip);
  const bars = candlePattern(clip.id, story);
  const pip = hostPortrait(clip);
  return (
    <Card
      type="button"
      disabled={!ready}
      onClick={() => ready && onPlay?.(clip)}
      title={clip.title}
    >
      <div className="thumb">
        <div className="candles" aria-hidden>
          {bars.map((b, i) => (
            <i key={i} className={b.up ? 'up' : 'dn'} style={{ height: b.h }} />
          ))}
        </div>
        <div className="pip" style={{ backgroundImage: `url(${pip.src})` }} aria-hidden />
        <div className="top" style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
          <Chip $tone="warn">{IS_DEMO_STREAM || clip.demo ? 'DEMO' : 'CLIP'}</Chip>
          <Chip>{fmtClipDuration(clip.durationSec)}</Chip>
          <Chip $tone={statusTone(clip.status)}>{clip.status}</Chip>
        </div>
        <div className="title">{clip.symbol ? `${clip.symbol} · ${clip.title}` : clip.title}</div>
      </div>
      <div className="foot">
        <span>
          {clip.host}
          {clip.symbol ? ` · ${clip.symbol}` : ''}
        </span>
        {ready ? (
          <Play size={13} />
        ) : clip.status === 'failed' ? (
          <GhostBtn
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              retryClip(clip.id);
            }}
          >
            <RefreshCw size={11} /> Retry
          </GhostBtn>
        ) : (
          <span>…</span>
        )}
      </div>
    </Card>
  );
}

export default function ClipRail({ clips, onPlay, empty, layout = 'rail' }) {
  if (!clips?.length) {
    return (
      <Empty $minH="90px">
        <strong>{empty || 'Sin clips aún'}</strong>
        Genera un highlight de 5 / 15 / 30s desde el live (máx. 30s).
      </Empty>
    );
  }
  const Wrap = layout === 'grid' ? Grid : Rail;
  return (
    <Wrap>
      {clips.map((c) => (
        <ClipCard key={c.id} clip={c} onPlay={onPlay} />
      ))}
    </Wrap>
  );
}
