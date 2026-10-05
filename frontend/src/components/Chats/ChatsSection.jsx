import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import styled from 'styled-components';
import { MessagesSquare, Send, Hash, Users, Pin, Target, CandlestickChart, Atom, Waves, BookOpen } from 'lucide-react';
import {
  ROOMS,
  roomMeta,
  roomPresence,
  loadMessages,
  appendMessage,
  subscribeChats,
  pinnedSignals,
} from '../../utils/chatStore';
import { linkSymbol } from '../../utils/linkBus';
import { Page, PageHead, Chip, GhostBtn, Empty, Note } from '../common/PageShell';
import { useDeskAuth } from '../../context/DeskAuth';

const Layout = styled.div`
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 208px minmax(0, 1fr) 232px;

  @media (max-width: 1080px) {
    grid-template-columns: 176px minmax(0, 1fr);
    .aside-right { display: none; }
  }
  @media (max-width: 720px) {
    grid-template-columns: minmax(0, 1fr);
    .aside-left { display: none; }
  }
`;

const MobileRooms = styled.div`
  display: none;
  gap: 4px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--border);
  overflow-x: auto;
  background: var(--surface);
  flex-shrink: 0;

  @media (max-width: 720px) {
    display: flex;
  }
`;

const Rail = styled.aside`
  border-right: 1px solid var(--border);
  background: var(--surface);
  overflow-y: auto;
  min-height: 0;
`;

const RailHead = styled.div`
  padding: 9px 12px;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.7px;
  text-transform: uppercase;
  color: var(--text-muted);
  border-bottom: 1px solid var(--border);
  background: var(--panel-header);
  position: sticky;
  top: 0;
`;

const RoomBtn = styled.button`
  display: block;
  width: 100%;
  padding: 9px 12px;
  border: none;
  border-left: 2px solid ${({ $active, $accent }) => ($active ? $accent : 'transparent')};
  background: ${({ $active }) =>
    $active ? 'color-mix(in srgb, var(--primary) 10%, transparent)' : 'transparent'};
  color: ${({ $active }) => ($active ? 'var(--text)' : 'var(--text-secondary)')};
  cursor: pointer;
  text-align: left;
  transition: background 120ms ease;

  &:hover { background: var(--surface-light); }

  .top {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    font-weight: 700;
  }
  .topic {
    margin-top: 3px;
    font-size: 10px;
    color: var(--text-muted);
    line-height: 1.4;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .dot {
    margin-left: auto;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: ${({ $accent }) => $accent};
  }
  svg { width: 12px; height: 12px; opacity: 0.8; }
`;

const Thread = styled.div`
  display: flex;
  flex-direction: column;
  min-height: 0;
  background: var(--background);
`;

const ThreadHead = styled.header`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 14px;
  border-bottom: 1px solid var(--border);
  background: var(--surface);
  flex-wrap: wrap;

  .t {
    display: flex;
    align-items: center;
    gap: 7px;
    font-size: 13px;
    font-weight: 800;
  }
  .topic {
    font-size: 10.5px;
    color: var(--text-muted);
    margin-top: 2px;
  }
`;

const Scroller = styled.div`
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

const Msg = styled.div`
  display: grid;
  grid-template-columns: 26px minmax(0, 1fr);
  gap: 9px;
  align-items: start;

  .av {
    width: 26px;
    height: 26px;
    border-radius: 5px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 10px;
    font-weight: 800;
    font-family: var(--font-family-mono);
    color: ${({ $me }) => ($me ? 'var(--primary)' : 'var(--text-secondary)')};
    border: 1px solid ${({ $me }) => ($me ? 'color-mix(in srgb, var(--primary) 50%, transparent)' : 'var(--border)')};
    background: ${({ $me }) => ($me ? 'color-mix(in srgb, var(--primary) 12%, transparent)' : 'var(--surface)')};
  }

  .meta {
    display: flex;
    align-items: baseline;
    gap: 7px;
    font-size: 11px;

    b { font-weight: 700; color: ${({ $me }) => ($me ? 'var(--primary)' : 'var(--text)')}; }
    time { font-size: 9.5px; color: var(--text-muted); font-family: var(--font-family-mono); }
  }

  .body {
    margin-top: 2px;
    font-size: 12px;
    color: var(--text-secondary);
    line-height: 1.5;
    word-break: break-word;
  }
`;

const SignalCard = styled.div`
  margin-top: 5px;
  border: 1px solid
    ${({ $action }) =>
      $action === 'COMPRA'
        ? 'color-mix(in srgb, var(--buy) 48%, transparent)'
        : $action === 'VENTA'
        ? 'color-mix(in srgb, var(--sell) 48%, transparent)'
        : 'var(--border)'};
  border-left-width: 3px;
  border-radius: 5px;
  background: ${({ $action }) =>
    $action === 'COMPRA'
      ? 'color-mix(in srgb, var(--buy) 8%, var(--surface))'
      : $action === 'VENTA'
      ? 'color-mix(in srgb, var(--sell) 8%, var(--surface))'
      : 'var(--surface)'};
  overflow: hidden;
  max-width: 460px;

  .head {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 10px;
    border-bottom: 1px solid color-mix(in srgb, var(--border) 70%, transparent);

    .sym {
      font-size: 13px;
      font-weight: 800;
      font-family: var(--font-family-mono);
    }
    .act {
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.5px;
      color: ${({ $action }) =>
        $action === 'COMPRA' ? 'var(--buy)' : $action === 'VENTA' ? 'var(--sell)' : 'var(--warning)'};
    }
    .origin {
      margin-left: auto;
      font-size: 9px;
      font-weight: 700;
      letter-spacing: 0.4px;
      text-transform: uppercase;
      color: var(--text-muted);
    }
  }

  ul {
    margin: 0;
    padding: 8px 10px 8px 26px;
    font-size: 11px;
    color: var(--text-secondary);
    line-height: 1.5;
  }

  .acts {
    display: flex;
    gap: 5px;
    padding: 0 10px 9px;
  }
`;

const Typing = styled.div`
  padding: 4px 14px 8px;
  font-size: 10.5px;
  color: var(--text-muted);
  font-style: italic;
  min-height: 20px;
`;

const Composer = styled.form`
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 9px 14px;
  border-top: 1px solid var(--border);
  background: var(--surface);

  input {
    flex: 1;
    height: 30px;
    padding: 0 10px;
    border: 1px solid var(--border);
    border-radius: 4px;
    background: var(--background);
    color: var(--text);
    font-size: 12px;
    outline: none;

    &:focus { border-color: var(--primary); }
    &::placeholder { color: var(--text-muted); }
  }
`;

const SendBtn = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 12px;
  border: 1px solid var(--primary);
  border-radius: 4px;
  background: color-mix(in srgb, var(--primary) 14%, transparent);
  color: var(--primary);
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;

  svg { width: 13px; height: 13px; }

  &:disabled { opacity: 0.4; cursor: not-allowed; }
  &:hover:not(:disabled) { background: color-mix(in srgb, var(--primary) 22%, transparent); }
`;

const Aside = styled.aside`
  border-left: 1px solid var(--border);
  background: var(--surface);
  overflow-y: auto;
  min-height: 0;
`;

const Member = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 12px;
  font-size: 11.5px;

  .dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: ${({ $on }) => ($on ? 'var(--buy)' : 'var(--text-muted)')};
  }
  .n { font-weight: 600; color: ${({ $on }) => ($on ? 'var(--text)' : 'var(--text-muted)')}; }
  .r { margin-left: auto; font-size: 9.5px; color: var(--text-muted); }
`;

const PinRow = styled.button`
  display: block;
  width: 100%;
  padding: 8px 12px;
  border: none;
  border-bottom: 1px solid color-mix(in srgb, var(--border) 60%, transparent);
  background: transparent;
  color: var(--text-secondary);
  text-align: left;
  cursor: pointer;

  &:hover { background: var(--surface-light); }

  .s {
    font-size: 11.5px;
    font-weight: 700;
    font-family: var(--font-family-mono);
    color: var(--text);
  }
  .a {
    font-size: 10px;
    font-weight: 700;
    color: ${({ $action }) =>
      $action === 'COMPRA' ? 'var(--buy)' : $action === 'VENTA' ? 'var(--sell)' : 'var(--warning)'};
  }
  .t { font-size: 9.5px; color: var(--text-muted); font-family: var(--font-family-mono); }
`;

const initials = (name) =>
  String(name || '?')
    .replace(/[^a-zA-Z0-9]/g, ' ')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

export default function ChatsSection({
  initialRoom = 'markets',
  onOpenChart,
  onOpenQuant,
  onOpenFlow,
  onAddToNotebook,
}) {
  const { isGuest, requestUpgrade } = useDeskAuth();
  const [room, setRoom] = useState(initialRoom);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const scroller = useRef(null);

  const meta = roomMeta(room);
  const presence = useMemo(() => roomPresence(room), [room]);
  const pins = pinnedSignals(8);

  const refresh = useCallback(() => {
    setMessages(loadMessages(room));
    setLoading(false);
  }, [room]);

  useEffect(() => {
    setLoading(true);
    // Local store reads are sync; the frame delay keeps the skeleton honest
    // instead of flashing, and mirrors a real fetch boundary.
    const id = setTimeout(refresh, 120);
    return () => clearTimeout(id);
  }, [refresh]);

  useEffect(() => subscribeChats(refresh), [refresh]);

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages]);

  const send = (e) => {
    e.preventDefault();
    if (requestUpgrade('chats')) return;
    const text = draft.trim();
    if (!text) return;
    appendMessage({ room, text, author: 'you' });
    setDraft('');
  };

  const openSymbol = (symbol, fn) => {
    if (!symbol) return;
    linkSymbol(symbol, 'chats');
    fn?.(symbol);
  };

  return (
    <Page>
      <PageHead
        icon={MessagesSquare}
        kicker="Live"
        title={`Chats · ${meta.label}`}
        subtitle="Qué: salas del desk. Qué importa: el pin COMPRA/VENTA. Acción: Chart, FLOW, QUANT o Notebook — no un callejón sin salida."
      >
        <Chip $tone="up">
          <Users /> {presence.online} en línea
        </Chip>
        <Chip $tone="warn" title="No hay backend de chat conectado: los mensajes viven en este navegador">
          LOCAL
        </Chip>
      </PageHead>

      <Layout>
        <MobileRooms>
          {ROOMS.map((r) => (
            <GhostBtn key={`m-${r.id}`} type="button" $active={room === r.id} onClick={() => setRoom(r.id)}>
              #{r.label}
            </GhostBtn>
          ))}
        </MobileRooms>
        <Rail className="aside-left">
          <RailHead>Salas</RailHead>
          {ROOMS.map((r) => (
            <RoomBtn
              key={r.id}
              type="button"
              $active={room === r.id}
              $accent={r.accent}
              onClick={() => setRoom(r.id)}
            >
              <div className="top">
                <Hash />
                {r.label}
                <span className="dot" />
              </div>
              <div className="topic">{r.topic}</div>
            </RoomBtn>
          ))}
        </Rail>

        <Thread>
          <ThreadHead>
            <div>
              <div className="t">
                <Hash size={14} color={meta.accent} />
                {meta.label}
              </div>
              <div className="topic">{meta.topic}</div>
            </div>
            <Chip $tone="primary">{messages.length} mensajes</Chip>
          </ThreadHead>

          <Scroller ref={scroller}>
            {loading ? (
              <Empty $minH="200px">
                <strong>Cargando sala…</strong>
              </Empty>
            ) : !messages.length ? (
              <Empty $minH="220px">
                <strong>Sala vacía</strong>
                Escribe el primer mensaje o comparte una señal desde el Neural Tree para arrancar el
                hilo.
              </Empty>
            ) : (
              messages.map((m) => {
                const me = m.author === 'you';
                return (
                  <Msg key={m.id} $me={me}>
                    <div className="av">{me ? 'YO' : initials(m.author)}</div>
                    <div>
                      <div className="meta">
                        <b>{me ? 'Tú' : m.author}</b>
                        <time>{new Date(m.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time>
                        {m.signal && (
                          <Chip $tone="primary">
                            <Pin /> señal
                          </Chip>
                        )}
                      </div>
                      {m.text && <div className="body">{m.text}</div>}
                      {m.signal && (
                        <SignalCard $action={m.signal.action}>
                          <div className="head">
                            <Target
                              size={14}
                              color={
                                m.signal.action === 'COMPRA'
                                  ? 'var(--buy)'
                                  : m.signal.action === 'VENTA'
                                  ? 'var(--sell)'
                                  : 'var(--warning)'
                              }
                            />
                            <span className="sym">{m.signal.symbol}</span>
                            <span className="act">
                              {m.signal.action}
                              {m.signal.confidence ? ` · ${m.signal.confidence}%` : ''}
                            </span>
                            <span className="origin">{m.signal.origin}</span>
                          </div>
                          {m.signal.reasons?.length > 0 && (
                            <ul>
                              {m.signal.reasons.map((r, i) => (
                                <li key={i}>{r}</li>
                              ))}
                            </ul>
                          )}
                          <div className="acts">
                            {onOpenChart && (
                              <GhostBtn type="button" onClick={() => openSymbol(m.signal.symbol, onOpenChart)}>
                                <CandlestickChart /> Chart
                              </GhostBtn>
                            )}
                            {onOpenFlow && (
                              <GhostBtn type="button" onClick={() => openSymbol(m.signal.symbol, onOpenFlow)}>
                                <Waves /> FLOW
                              </GhostBtn>
                            )}
                            {onOpenQuant && (
                              <GhostBtn type="button" onClick={() => openSymbol(m.signal.symbol, onOpenQuant)}>
                                <Atom /> Quant
                              </GhostBtn>
                            )}
                            {onAddToNotebook && (
                              <GhostBtn
                                type="button"
                                onClick={() =>
                                  onAddToNotebook({
                                    symbol: m.signal.symbol,
                                    side: m.signal.action === 'VENTA' ? 'SELL' : m.signal.action === 'COMPRA' ? 'BUY' : undefined,
                                    source: 'chats',
                                    title: `${m.signal.symbol} · pin ${m.signal.action}`,
                                    notes: (m.signal.reasons || []).join('\n- '),
                                  })
                                }
                              >
                                <BookOpen /> Notebook
                              </GhostBtn>
                            )}
                          </div>
                        </SignalCard>
                      )}
                    </div>
                  </Msg>
                );
              })
            )}
          </Scroller>

          <Typing>{presence.typing ? `${presence.typing} está escribiendo…` : ''}</Typing>

          <Composer onSubmit={send}>
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={isGuest ? 'Cuenta requerida para mensajes persistentes…' : `Mensaje en #${meta.label}…`}
              aria-label="Escribir mensaje"
              maxLength={480}
            />
            <SendBtn type="submit" disabled={!isGuest && !draft.trim()}>
              <Send /> Enviar
            </SendBtn>
          </Composer>
        </Thread>

        <Aside className="aside-right">
          <RailHead>Pins de señal</RailHead>
          {pins.length ? (
            pins.map((p) => (
              <PinRow
                key={p.id}
                type="button"
                $action={p.signal.action}
                onClick={() => {
                  setRoom(p.room);
                  linkSymbol(p.signal.symbol, 'chats');
                  onOpenChart?.(p.signal.symbol);
                }}
              >
                <div className="s">{p.signal.symbol}</div>
                <div className="a">
                  {p.signal.action}
                  {p.signal.confidence ? ` · ${p.signal.confidence}%` : ''}
                </div>
                <div className="t">
                  #{p.room} · {new Date(p.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </div>
              </PinRow>
            ))
          ) : (
            <div style={{ padding: 12 }}>
              <Note>
                <Pin />
                Sin pins todavía. Usa “Compartir en Chats” en el Neural Tree o en Quant.
              </Note>
            </div>
          )}

          <RailHead style={{ marginTop: 8 }}>Roster</RailHead>
          {presence.members.map((m) => (
            <Member key={m.id} $on={m.online}>
              <span className="dot" />
              <span className="n">{m.name}</span>
              <span className="r">{m.role}</span>
            </Member>
          ))}

          <div style={{ padding: 12 }}>
            <Note>
              <MessagesSquare />
              Sin backend de chat: el hilo y el roster son locales de este navegador. El contrato de
              datos ya está listo para conectar REST + socket sin tocar la UI.
            </Note>
          </div>
        </Aside>
      </Layout>
    </Page>
  );
}
