import React, { useMemo, useState } from 'react';
import styled from 'styled-components';
import { Scissors, X } from 'lucide-react';
import { GhostBtn, Chip } from '../common/PageShell';
import { AlertManager } from '../../utils/alerts';
import {
  CLIP_MAX_SEC,
  CLIP_PRESETS,
  CLIP_OVER_LIMIT_MSG,
  clampClipDuration,
  queueClip,
  momentsFor,
  fmtClipDuration,
} from '../../utils/streamStore';

const Backdrop = styled.div`
  position: fixed;
  inset: 0;
  z-index: 85;
  background: rgba(0, 0, 0, 0.55);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
`;

const Sheet = styled.form`
  width: min(480px, 100%);
  max-height: min(88vh, 640px);
  overflow: auto;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 8px;
`;

const Head = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 16px 10px;
  border-bottom: 1px solid var(--border);

  h2 { font-size: 15px; font-weight: 800; }
  p {
    margin-top: 4px;
    font-size: 11.5px;
    color: var(--text-secondary);
    line-height: 1.45;
  }
`;

const Body = styled.div`
  padding: 14px 16px 8px;
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

const Field = styled.label`
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.5px;
  text-transform: uppercase;
  color: var(--text-muted);

  input, select {
    height: 32px;
    padding: 0 10px;
    border: 1px solid var(--border);
    border-radius: 4px;
    background: var(--background);
    color: var(--text);
    font-size: 12.5px;
    font-weight: 500;
    font-family: inherit;
    text-transform: none;
    letter-spacing: 0;
  }
`;

const Row = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
`;

const Foot = styled.div`
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 10px 16px 14px;
`;

export default function ClipComposer({ stream, onClose, onQueued }) {
  const moments = useMemo(() => momentsFor(stream?.id), [stream?.id]);
  const [durationSec, setDurationSec] = useState(15);
  const [source, setSource] = useState('last');
  const [momentId, setMomentId] = useState(moments[0]?.id || '');
  const [title, setTitle] = useState('');
  const [tags, setTags] = useState((stream?.tags || []).slice(0, 2).join(', '));
  const [symbol, setSymbol] = useState(stream?.symbols?.[0] || '');
  const [busy, setBusy] = useState(false);

  const submit = (e) => {
    e.preventDefault();
    if (busy) return;
    const cap = clampClipDuration(durationSec);
    if (!cap.ok) {
      AlertManager.warning(cap.error || CLIP_OVER_LIMIT_MSG);
      return;
    }
    if (source === 'moment' && !momentId) {
      AlertManager.warning('Marca un momento primero (Mark moment)');
      return;
    }
    setBusy(true);
    const res = queueClip({
      streamId: stream.id,
      durationSec: cap.durationSec,
      source,
      momentId: source === 'moment' ? momentId : undefined,
      title,
      tags,
      symbol,
    });
    setBusy(false);
    if (!res.ok) {
      AlertManager.warning(res.error || CLIP_OVER_LIMIT_MSG);
      return;
    }
    AlertManager.success(`Clip ${fmtClipDuration(cap.durationSec)} en process · DEMO`);
    onQueued?.(res.clip);
    onClose?.();
  };

  return (
    <Backdrop role="dialog" aria-modal="true" aria-labelledby="clip-gen-title" onClick={onClose}>
      <Sheet onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <Head>
          <div>
            <h2 id="clip-gen-title">Generar clip</h2>
            <p>
              Highlight de máximo {CLIP_MAX_SEC}s. DEMO: no recorta un CDN — queda un preview reproducible in-app.
            </p>
          </div>
          <GhostBtn type="button" onClick={onClose} aria-label="Cerrar">
            <X />
          </GhostBtn>
        </Head>
        <Body>
          <Field>
            Duración
            <Row>
              {CLIP_PRESETS.map((n) => (
                <GhostBtn
                  key={n}
                  type="button"
                  $active={durationSec === n}
                  onClick={() => setDurationSec(n)}
                >
                  {n}s
                </GhostBtn>
              ))}
            </Row>
          </Field>
          <Field>
            Origen
            <Row>
              <GhostBtn type="button" $active={source === 'last'} onClick={() => setSource('last')}>
                Últimos {durationSec}s
              </GhostBtn>
              <GhostBtn type="button" $active={source === 'moment'} onClick={() => setSource('moment')}>
                Desde Mark moment
              </GhostBtn>
            </Row>
          </Field>
          {source === 'moment' && (
            <Field>
              Momento
              {moments.length ? (
                <select value={momentId} onChange={(e) => setMomentId(e.target.value)}>
                  {moments.map((m) => (
                    <option key={m.id} value={m.id}>
                      @{m.offsetSec}s · {m.note || m.title || 'moment'}
                    </option>
                  ))}
                </select>
              ) : (
                <Chip $tone="warn">No hay momentos — usa Mark moment en la barra del host</Chip>
              )}
            </Field>
          )}
          <Field>
            Título corto
            <input
              maxLength={80}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={`${stream?.title || 'Live'} · ${durationSec}s`}
            />
          </Field>
          <Field>
            Tags (opcional)
            <input maxLength={80} value={tags} onChange={(e) => setTags(e.target.value)} placeholder="Macro, CPI" />
          </Field>
          <Field>
            Símbolo
            <input maxLength={12} value={symbol} onChange={(e) => setSymbol(e.target.value.toUpperCase())} placeholder="BTCUSD" />
          </Field>
          <Chip $tone="warn">DEMO · hard cap {CLIP_MAX_SEC}s</Chip>
        </Body>
        <Foot>
          <GhostBtn type="button" onClick={onClose}>
            Cancelar
          </GhostBtn>
          <GhostBtn type="submit" $active disabled={busy}>
            <Scissors size={12} /> Generar {durationSec}s
          </GhostBtn>
        </Foot>
      </Sheet>
    </Backdrop>
  );
}
