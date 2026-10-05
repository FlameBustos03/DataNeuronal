import React, { useEffect, useRef } from 'react';
import styled from 'styled-components';
import {
  SETUP_TAGS,
  CONFLUENCE_OPTS,
  EMOTION_TAGS,
  TEMPLATES,
  impliedPnlPct,
  validateForFinal,
  resizeImageFile,
} from '../../utils/notebookStore';
import { AlertManager } from '../../utils/alerts';
import { GhostBtn, Chip } from '../common/PageShell';

const Form = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 0;
  overflow-y: auto;
  padding: 10px 12px 16px;
`;

const Field = styled.label`
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.4px;
  text-transform: uppercase;
  color: var(--text-muted);

  input, select, textarea {
    border: 1px solid var(--border);
    border-radius: 3px;
    background: var(--background);
    color: var(--text);
    font-size: 12px;
    font-family: var(--font-family-primary);
    padding: 0 8px;
    &:focus { outline: none; border-color: var(--primary); }
  }
  input, select { height: 28px; }
  textarea {
    min-height: ${({ $h }) => $h || '72px'};
    padding: 7px 8px;
    resize: vertical;
    font-family: var(--font-family-primary);
    line-height: 1.45;
  }
`;

const Row = styled.div`
  display: grid;
  grid-template-columns: ${({ $cols }) => $cols || '1fr 1fr'};
  gap: 8px;
`;

const Tags = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
`;

const Tag = styled.button`
  height: 22px;
  padding: 0 8px;
  border-radius: 3px;
  border: 1px solid ${({ $on }) => ($on ? 'var(--primary)' : 'var(--border)')};
  background: ${({ $on }) => ($on ? 'color-mix(in srgb, var(--primary) 16%, transparent)' : 'transparent')};
  color: ${({ $on }) => ($on ? 'var(--primary)' : 'var(--text-secondary)')};
  font-size: 10px;
  font-weight: 600;
  cursor: pointer;
`;

const SideBtn = styled.button`
  height: 28px;
  border: 1px solid ${({ $on, $s }) => ($on ? ($s === 'BUY' ? 'var(--buy)' : 'var(--sell)') : 'var(--border)')};
  background: ${({ $on, $s }) =>
    $on ? ($s === 'BUY' ? 'color-mix(in srgb, var(--buy) 16%, transparent)' : 'color-mix(in srgb, var(--sell) 16%, transparent)') : 'transparent'};
  color: ${({ $s }) => ($s === 'BUY' ? 'var(--buy)' : 'var(--sell)')};
  font-size: 11px;
  font-weight: 800;
  border-radius: 3px;
  cursor: pointer;
`;

const Save = styled.button`
  height: 32px;
  border: none;
  border-radius: 3px;
  background: var(--primary);
  color: #fff;
  font-size: 12px;
  font-weight: 800;
  cursor: pointer;
  &:disabled { opacity: 0.45; }
`;

const Ghost = styled.button`
  height: 28px;
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text-secondary);
  font-size: 11px;
  font-weight: 600;
  border-radius: 3px;
  cursor: pointer;
  &:hover { color: var(--text); border-color: var(--primary); }
`;

const Hint = styled.div`
  font-size: 10px;
  color: var(--text-muted);
  font-family: var(--font-family-mono);
`;

const Shots = styled.div`
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  img {
    width: 88px;
    height: 56px;
    object-fit: cover;
    border: 1px solid var(--border);
    border-radius: 3px;
  }
`;

function toggle(list, id) {
  const set = new Set(list || []);
  if (set.has(id)) set.delete(id);
  else set.add(id);
  return [...set];
}

function insertAround(el, before, after = before) {
  if (!el) return;
  const start = el.selectionStart ?? el.value.length;
  const end = el.selectionEnd ?? el.value.length;
  const sel = el.value.slice(start, end) || 'texto';
  const next = el.value.slice(0, start) + before + sel + after + el.value.slice(end);
  const caret = start + before.length + sel.length + after.length;
  return { next, caret };
}

export default function NotebookEditor({
  entry,
  onChange,
  onSave,
  onCancel,
  onDuplicate,
  onDelete,
  onOpenChart,
  onOpenFlow,
}) {
  const notesRef = useRef(null);
  const fileRef = useRef(null);
  const entryRef = useRef(entry);
  entryRef.current = entry;

  const set = (patch) => onChange({ ...entry, ...patch });

  useEffect(() => {
    const onPaste = async (e) => {
      const item = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith('image/'));
      if (!item) return;
      e.preventDefault();
      try {
        const file = item.getAsFile();
        const shot = await resizeImageFile(file);
        const cur = entryRef.current;
        onChange({ ...cur, images: [...(cur.images || []), shot].slice(0, 2) });
        AlertManager.success('Screenshot pegado');
      } catch (err) {
        AlertManager.error(err.message || 'No se pudo pegar');
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [onChange]);

  const md = (before, after) => {
    const res = insertAround(notesRef.current, before, after);
    if (!res) return;
    set({ notes: res.next });
    requestAnimationFrame(() => {
      const el = notesRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(res.caret, res.caret);
    });
  };

  const pct = impliedPnlPct(entry);
  const save = (asFinal) => {
    const next = {
      ...entry,
      status: asFinal ? 'final' : entry.status,
      presentable: asFinal ? true : entry.presentable,
    };
    if (asFinal) {
      const errs = validateForFinal(next);
      if (errs.length) {
        AlertManager.error(errs[0]);
        return;
      }
    }
    onSave(next);
  };

  const addFile = async (file) => {
    try {
      const shot = await resizeImageFile(file);
      set({ images: [...(entry.images || []), shot].slice(0, 2) });
    } catch (err) {
      AlertManager.error(err.message || 'Imagen rechazada');
    }
  };

  return (
    <Form>
      <Row $cols="1fr auto">
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {TEMPLATES.map((t) => (
            <GhostBtn key={t.id} type="button" onClick={() => set({ ...t.patch, title: entry.title || t.patch.title })}>
              {t.label}
            </GhostBtn>
          ))}
        </div>
        <Chip $tone={entry.status === 'final' ? 'up' : 'muted'}>{entry.status === 'final' ? 'FINAL' : 'DRAFT'}</Chip>
      </Row>

      <Field>
        Título
        <input value={entry.title} onChange={(e) => set({ title: e.target.value })} placeholder="Setup + resultado en una línea" />
      </Field>

      <Row $cols="1fr 1fr 1fr">
        <Field>
          Fecha / sesión
          <input type="date" value={entry.sessionDate || ''} onChange={(e) => set({ sessionDate: e.target.value })} />
        </Field>
        <Field>
          Símbolo
          <input value={entry.symbol} onChange={(e) => set({ symbol: e.target.value.toUpperCase() })} placeholder="BTCUSD" />
        </Field>
        <Field>
          Setup
          <select value={entry.setup} onChange={(e) => set({ setup: e.target.value })}>
            <option value="">—</option>
            {SETUP_TAGS.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </Field>
      </Row>

      <Row>
        <div>
          <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: 0.4, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 4 }}>Side</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            <SideBtn type="button" $s="BUY" $on={entry.side === 'BUY'} onClick={() => set({ side: 'BUY' })}>BUY</SideBtn>
            <SideBtn type="button" $s="SELL" $on={entry.side === 'SELL'} onClick={() => set({ side: 'SELL' })}>SELL</SideBtn>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6, alignItems: 'flex-end' }}>
          {onOpenChart && entry.symbol && (
            <Ghost type="button" onClick={() => onOpenChart(entry.symbol)}>Chart</Ghost>
          )}
          {onOpenFlow && entry.symbol && (
            <Ghost type="button" onClick={() => onOpenFlow(entry.symbol)}>FLOW</Ghost>
          )}
        </div>
      </Row>

      <div>
        <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: 0.4, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 4 }}>Tags / tesis</div>
        <Tags>
          {SETUP_TAGS.map((s) => (
            <Tag key={s} type="button" $on={(entry.tags || []).includes(s)} onClick={() => set({ tags: toggle(entry.tags, s) })}>
              {s}
            </Tag>
          ))}
        </Tags>
      </div>

      <Row $cols="1fr 1fr 1fr 1fr">
        <Field>
          Entrada
          <input value={entry.entryPrice} onChange={(e) => set({ entryPrice: e.target.value })} inputMode="decimal" />
        </Field>
        <Field>
          Salida
          <input value={entry.exitPrice} onChange={(e) => set({ exitPrice: e.target.value })} inputMode="decimal" />
        </Field>
        <Field>
          Size
          <input value={entry.size} onChange={(e) => set({ size: e.target.value })} />
        </Field>
        <Field>
          Riesgo
          <input value={entry.risk} onChange={(e) => set({ risk: e.target.value })} placeholder="% o $" />
        </Field>
      </Row>

      <Row $cols="1fr 1fr 1fr">
        <Field>
          PnL %
          <input value={entry.pnlPct} onChange={(e) => set({ pnlPct: e.target.value })} placeholder={pct != null ? pct.toFixed(2) : 'obligatorio en Final'} />
        </Field>
        <Field>
          PnL $
          <input value={entry.pnlUsd} onChange={(e) => set({ pnlUsd: e.target.value })} />
        </Field>
        <Field>
          R-múltiplo
          <input value={entry.rMultiple} onChange={(e) => set({ rMultiple: e.target.value })} />
        </Field>
      </Row>
      <Hint>
        {pct != null ? `PnL % efectivo ${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%` : 'Sin %: escribe PnL % o entrada/salida'}
        {entry.source ? ` · origen ${entry.source}` : ''}
      </Hint>

      <Field $h="110px">
        ¿Por qué gané / perdí esta cantidad?
        <textarea
          value={entry.why}
          onChange={(e) => set({ why: e.target.value })}
          placeholder="Obligatorio para Final y PDF. Tesis, ejecución, qué validó o invalidó el edge."
        />
      </Field>

      <div>
        <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: 0.4, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 4 }}>Confluencias</div>
        <Tags>
          {CONFLUENCE_OPTS.map((c) => (
            <Tag key={c.id} type="button" $on={(entry.confluences || []).includes(c.id)} onClick={() => set({ confluences: toggle(entry.confluences, c.id) })}>
              {c.label}
            </Tag>
          ))}
        </Tags>
      </div>

      <Row>
        <Field>
          Disciplina 1–5
          <select value={entry.emotion} onChange={(e) => set({ emotion: Number(e.target.value) })}>
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </Field>
        <div>
          <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: 0.4, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 4 }}>Emoción</div>
          <Tags>
            {EMOTION_TAGS.map((t) => (
              <Tag key={t} type="button" $on={(entry.emotionTags || []).includes(t)} onClick={() => set({ emotionTags: toggle(entry.emotionTags, t) })}>
                {t}
              </Tag>
            ))}
          </Tags>
        </div>
      </Row>

      <Field $h="90px">
        Notas (markdown simple)
        <div style={{ display: 'flex', gap: 4, marginBottom: 4 }}>
          <GhostBtn type="button" onClick={() => md('**', '**')}>Bold</GhostBtn>
          <GhostBtn type="button" onClick={() => md('\n- ', '')}>Lista</GhostBtn>
          <GhostBtn type="button" onClick={() => md('\n## ', '')}>H2</GhostBtn>
        </div>
        <textarea
          ref={notesRef}
          value={entry.notes}
          onChange={(e) => set({ notes: e.target.value })}
        />
      </Field>

      <div>
        <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: 0.4, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 4 }}>
          Screenshots (máx. 2 · pegar o subir)
        </div>
        <Shots>
          {(entry.images || []).map((img, i) => (
            <div key={i}>
              <img src={img.dataUrl} alt={img.name} />
              <Ghost type="button" onClick={() => set({ images: entry.images.filter((_, j) => j !== i) })}>Quitar</Ghost>
            </div>
          ))}
        </Shots>
        {(entry.images || []).length < 2 && (
          <>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) addFile(f);
                e.target.value = '';
              }}
            />
            <Ghost type="button" onClick={() => fileRef.current?.click()}>Subir imagen</Ghost>
          </>
        )}
      </div>

      <Row>
        <label style={{ fontSize: 11, color: 'var(--text-secondary)', display: 'flex', gap: 6, alignItems: 'center' }}>
          <input
            type="checkbox"
            checked={Boolean(entry.presentable)}
            onChange={(e) => set({ presentable: e.target.checked })}
          />
          Presentable (PDF)
        </label>
        <label style={{ fontSize: 11, color: 'var(--text-secondary)', display: 'flex', gap: 6, alignItems: 'center' }}>
          <input
            type="checkbox"
            checked={entry.status === 'final'}
            onChange={(e) => set({ status: e.target.checked ? 'final' : 'draft' })}
          />
          Final
        </label>
      </Row>

      <Row $cols="1fr 1fr">
        <Save type="button" onClick={() => save(false)}>Guardar</Save>
        <Save type="button" onClick={() => save(true)}>Guardar Final</Save>
      </Row>
      <Row $cols="1fr 1fr 1fr">
        <Ghost type="button" onClick={onCancel}>Cerrar</Ghost>
        <Ghost type="button" onClick={onDuplicate}>Duplicar</Ghost>
        <Ghost type="button" onClick={onDelete}>Eliminar</Ghost>
      </Row>
    </Form>
  );
}
