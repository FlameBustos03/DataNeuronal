import React, { useEffect, useMemo, useRef, useState } from 'react';
import styled from 'styled-components';
import { Pause, Play, FastForward, BookOpen } from 'lucide-react';
import { Card, CardHead, CardBody, Chip, GhostBtn, Empty, Note } from '../common/PageShell';
import { formatLocalTime, formatLocalDateTime } from '../../utils/localTime';

const Stage = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const Ohlc = styled.div`
  font-family: var(--font-family-mono);
  font-size: 13px;
  font-weight: 700;
  padding: 8px 12px;
  span { color: var(--text-muted); font-weight: 500; margin-right: 6px; }
`;

const Bars = styled.div`
  display: flex;
  align-items: flex-end;
  gap: 2px;
  height: 120px;
  padding: 8px 12px;
  background: var(--background);
`;

const Bar = styled.div`
  flex: 1;
  min-width: 3px;
  height: ${({ $h }) => Math.max(4, $h)}%;
  background: ${({ $up, $on }) =>
    $on ? ($up ? 'var(--buy)' : 'var(--sell)') : 'color-mix(in srgb, var(--text-muted) 35%, transparent)'};
  opacity: ${({ $on }) => ($on ? 1 : 0.45)};
`;

const Scrub = styled.input`
  width: 100%;
  accent-color: var(--primary);
`;

const Tools = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  padding: 0 12px 10px;
`;

function candleUp(c) {
  return (c?.y?.[3] || 0) >= (c?.y?.[0] || 0);
}

export default function SessionReplay({
  candles = [],
  symbol = 'BTCUSD',
  confluence = null,
  onAddToNotebook,
}) {
  const [idx, setIdx] = useState(() => Math.max(0, candles.length - 1));
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const timer = useRef(null);

  useEffect(() => {
    setIdx(Math.max(0, candles.length - 1));
    setPlaying(false);
  }, [symbol, candles.length]);

  useEffect(() => {
    if (!playing || !candles.length) return undefined;
    timer.current = setInterval(() => {
      setIdx((i) => {
        if (i >= candles.length - 1) {
          setPlaying(false);
          return i;
        }
        return i + 1;
      });
    }, Math.max(80, 420 / speed));
    return () => clearInterval(timer.current);
  }, [playing, speed, candles.length]);

  const slice = candles.slice(0, idx + 1);
  const cur = candles[idx];
  const highs = slice.map((c) => c.y[1]);
  const maxH = Math.max(...highs, 1);
  const minL = Math.min(...slice.map((c) => c.y[2]), 0);
  const span = Math.max(1e-9, maxH - minL);

  const ohlc = useMemo(() => {
    if (!cur) return null;
    const [o, h, l, c] = cur.y;
    return { o, h, l, c, v: cur.v, t: cur.x };
  }, [cur]);

  if (!candles.length) {
    return (
      <Empty $minH="220px">
        <strong>Sin velas para replay</strong>
        Carga un símbolo LIVE en Chart/Analysis. No hay histórico tick-a-tick guardado en este build —
        el replay usa las velas de la sesión cargada.
      </Empty>
    );
  }

  return (
    <Card>
      <CardHead>
        <span className="h">Session Replay · {symbol}</span>
        <Chip $tone="warn">VELAS DE SESIÓN</Chip>
      </CardHead>
      <Stage>
        <Ohlc style={{ color: ohlc && ohlc.c >= ohlc.o ? 'var(--buy)' : 'var(--sell)' }}>
          {ohlc ? (
            <>
              <span>O</span>
              {ohlc.o.toFixed(ohlc.o >= 10 ? 2 : 4)}{' '}
              <span>H</span>
              {ohlc.h.toFixed(ohlc.h >= 10 ? 2 : 4)}{' '}
              <span>L</span>
              {ohlc.l.toFixed(ohlc.l >= 10 ? 2 : 4)}{' '}
              <span>C</span>
              {ohlc.c.toFixed(ohlc.c >= 10 ? 2 : 4)}
              {Number.isFinite(ohlc.v) ? (
                <>
                  {' '}
                  <span>Vol</span>
                  {Number(ohlc.v).toFixed(0)}
                </>
              ) : null}
            </>
          ) : (
            '—'
          )}
        </Ohlc>
        <Bars>
          {slice.slice(-80).map((c, i, arr) => {
            const h = ((c.y[1] - minL) / span) * 100;
            return <Bar key={c.x || i} $h={h} $up={candleUp(c)} $on={i === arr.length - 1} />;
          })}
        </Bars>
        <CardBody $pad="0 12px">
          <Scrub
            type="range"
            min={0}
            max={Math.max(0, candles.length - 1)}
            value={idx}
            onChange={(e) => {
              setPlaying(false);
              setIdx(Number(e.target.value));
            }}
          />
        </CardBody>
        <Tools>
          <GhostBtn type="button" onClick={() => setPlaying((p) => !p)}>
            {playing ? <Pause size={12} /> : <Play size={12} />}
            {playing ? 'Pause' : 'Play'}
          </GhostBtn>
          {[1, 2, 4].map((s) => (
            <GhostBtn key={s} type="button" $active={speed === s} onClick={() => setSpeed(s)}>
              <FastForward size={11} /> {s}x
            </GhostBtn>
          ))}
          <Chip $tone="muted">
            {idx + 1}/{candles.length}
            {ohlc?.t ? ` · ${formatLocalDateTime(ohlc.t)}` : ''}
          </Chip>
          {confluence?.action && <Chip $tone={confluence.tone}>{confluence.action}</Chip>}
          {onAddToNotebook && (
            <GhostBtn
              type="button"
              onClick={() =>
                onAddToNotebook({
                  symbol,
                  source: 'replay',
                  setup: 'session-replay',
                  title: `${symbol} · replay ${ohlc?.t ? formatLocalTime(ohlc.t) : ''}`,
                  notes: [
                    ohlc ? `OHLC ${ohlc.o} / ${ohlc.h} / ${ohlc.l} / ${ohlc.c}` : '',
                    confluence?.action ? `Confluence ${confluence.action} (${confluence.score100})` : '',
                    confluence?.reasons?.[0] || '',
                  ]
                    .filter(Boolean)
                    .join('\n'),
                })
              }
            >
              <BookOpen size={12} /> Add replay moment
            </GhostBtn>
          )}
        </Tools>
        <CardBody>
          <Note>
            Replay de las velas cargadas en esta sesión (no un VOD de ticks). Las burbujas FLOW históricas no
            se reconstruyen: el volumen de vela es el proxy honesto.
          </Note>
        </CardBody>
      </Stage>
    </Card>
  );
}
