import React, { useState } from 'react';
import styled from 'styled-components';
import { Radio, X } from 'lucide-react';
import { KINDS, CATEGORIES, startStream } from '../../utils/streamStore';
import { GhostBtn, Chip } from '../common/PageShell';
import { AlertManager } from '../../utils/alerts';
import { useDeskAuth } from '../../context/DeskAuth';

const Backdrop = styled.div`
  position: fixed;
  inset: 0;
  z-index: 80;
  background: rgba(0, 0, 0, 0.55);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
`;

const Sheet = styled.form`
  width: min(520px, 100%);
  max-height: min(88vh, 720px);
  overflow: auto;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 8px;
  display: flex;
  flex-direction: column;
`;

const Head = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 16px 10px;
  border-bottom: 1px solid var(--border);

  h2 {
    font-size: 15px;
    font-weight: 800;
  }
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

  input,
  textarea,
  select {
    height: ${({ $area }) => ($area ? 'auto' : '32px')};
    padding: ${({ $area }) => ($area ? '8px 10px' : '0 10px')};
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

  textarea {
    min-height: 72px;
    resize: vertical;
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

const Note = styled.p`
  font-size: 10.5px;
  color: var(--text-muted);
  line-height: 1.45;
  margin: 0;
`;

export default function GoLiveWizard({ session, onClose, onStarted }) {
  const { requestUpgrade } = useDeskAuth();
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState('trader');
  const [category, setCategory] = useState('markets');
  const [description, setDescription] = useState('');
  const [symbols, setSymbols] = useState('');
  const [privacy, setPrivacy] = useState('public');
  const [busy, setBusy] = useState(false);

  const submit = (e) => {
    e.preventDefault();
    if (requestUpgrade('golive')) {
      onClose?.();
      return;
    }
    if (busy) return;
    setBusy(true);
    const res = startStream({
      title,
      kind,
      category,
      description,
      symbols,
      privacy,
      host: session?.name || session?.email || 'Desk host',
      hostEmail: session?.email || '',
    });
    setBusy(false);
    if (!res.ok) {
      AlertManager.error(res.error || 'No se pudo abrir el live');
      return;
    }
    AlertManager.success('DEMO LIVE abierto — preview local, sin CDN');
    onStarted?.(res.stream);
  };

  return (
    <Backdrop role="dialog" aria-modal="true" aria-labelledby="golive-title" onClick={onClose}>
      <Sheet onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <Head>
          <div>
            <h2 id="golive-title">Start Stream</h2>
            <p>
              Mesa en vivo de QuantumNeuronalView. Cámara y pantalla son preview local: la audiencia ve el desk DEMO
              hasta que haya un provider.
            </p>
          </div>
          <GhostBtn type="button" onClick={onClose} aria-label="Cerrar">
            <X />
          </GhostBtn>
        </Head>
        <Body>
          <Field>
            Título
            <input
              required
              maxLength={80}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={kind === 'news' ? 'CPI Watch — duration desk' : 'Tape reading · sesión BTC'}
            />
          </Field>
          <Field>
            Tipo de canal
            <Row>
              {KINDS.map((k) => (
                <GhostBtn key={k.id} type="button" $active={kind === k.id} onClick={() => setKind(k.id)}>
                  {k.label}
                </GhostBtn>
              ))}
            </Row>
          </Field>
          <Field>
            Categoría
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </Field>
          <Field $area>
            Descripción / headline
            <textarea
              maxLength={400}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Qué vas a cubrir. Sin promesas de PnL."
            />
          </Field>
          <Field>
            Símbolos (tickers)
            <input
              value={symbols}
              onChange={(e) => setSymbols(e.target.value)}
              placeholder="BTCUSD, ES, AAPL"
            />
          </Field>
          <Field>
            Privacidad
            <Row>
              <GhostBtn type="button" $active={privacy === 'public'} onClick={() => setPrivacy('public')}>
                Public
              </GhostBtn>
              <GhostBtn type="button" $active={privacy === 'desk'} onClick={() => setPrivacy('desk')}>
                Desk-only
              </GhostBtn>
            </Row>
          </Field>
          <Chip $tone="warn">DEMO LIVE</Chip>
          <Note>
            Desk-only es un flag local en este build (no hay ACL de servidor). No es consejo financiero.
          </Note>
        </Body>
        <Foot>
          <GhostBtn type="button" onClick={onClose}>
            Cancelar
          </GhostBtn>
          <GhostBtn type="submit" $active disabled={busy}>
            <Radio size={12} /> Go Live
          </GhostBtn>
        </Foot>
      </Sheet>
    </Backdrop>
  );
}
