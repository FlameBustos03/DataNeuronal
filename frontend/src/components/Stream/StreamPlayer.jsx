import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import styled from 'styled-components';
import {
  ArrowLeft,
  BookOpen,
  CandlestickChart,
  Flag,
  Heart,
  Mic,
  MicOff,
  MonitorUp,
  Pause,
  Play,
  Radio,
  Send,
  Share2,
  Square,
  UserPlus,
  Video,
  VideoOff,
  VolumeX,
  Waves,
  Globe,
  Atom,
  Scissors,
} from 'lucide-react';
import BroadcastStage from './BroadcastStage';
import ClipRail from './ClipRail';
import ClipPlayer from './ClipPlayer';
import ClipComposer from './ClipComposer';
import { Chip, GhostBtn, Empty, Note } from '../common/PageShell';
import { AlertManager } from '../../utils/alerts';
import {
  snapshotStreams,
  subscribeStreams,
  postChat,
  seedChatTick,
  toggleFollow,
  toggleLike,
  reportStream,
  markMoment,
  updateStream,
  endStream,
  ensureWelcome,
  bumpViewers,
  fmtViewers,
  fmtElapsed,
  kindBadge,
  IS_DEMO_STREAM,
  queueClip,
  CLIP_MAX_SEC,
  CLIP_OVER_LIMIT_MSG,
  fmtClipDuration,
} from '../../utils/streamStore';

const Shell = styled.div`
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
`;

const Top = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--border);
  background: var(--surface);
  flex-shrink: 0;
  flex-wrap: wrap;

  h1 {
    font-size: 14px;
    font-weight: 800;
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  .sub {
    margin-top: 3px;
    font-size: 11px;
    color: var(--text-secondary);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    justify-content: flex-end;
  }
`;

const Grid = styled.div`
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 300px;
  grid-template-rows: minmax(0, 1fr) auto;

  @media (max-width: 960px) {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto minmax(180px, 1fr) auto;
  }
`;

const StageCol = styled.div`
  min-width: 0;
  min-height: 0;
  overflow: auto;
  display: flex;
  flex-direction: column;
  background: var(--background);
`;

const VideoBox = styled.div`
  position: relative;
  background: #07090c;

  video {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    background: #000;
    z-index: 2;
    opacity: ${({ $show }) => ($show ? 1 : 0)};
    pointer-events: none;
  }

  .local-tag {
    position: absolute;
    top: 10px;
    left: 12px;
    z-index: 3;
    font-size: 9px;
    font-weight: 800;
    letter-spacing: 1px;
    color: var(--warning);
    pointer-events: none;
  }
`;

const Paused = styled.div`
  position: absolute;
  inset: 0;
  z-index: 4;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.55);
  color: var(--text);
  font-size: 13px;
  font-weight: 700;
`;

const Meta = styled.div`
  padding: 10px 14px 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  border-top: 1px solid var(--border);
`;

const TickerRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
`;

const ChatCol = styled.aside`
  min-height: 0;
  display: flex;
  flex-direction: column;
  border-left: 1px solid var(--border);
  background: var(--surface);

  @media (max-width: 960px) {
    border-left: none;
    border-top: 1px solid var(--border);
    min-height: 220px;
  }
`;

const ChatHead = styled.div`
  padding: 8px 12px;
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.7px;
  text-transform: uppercase;
  color: var(--text-muted);
  border-bottom: 1px solid var(--border);
  display: flex;
  justify-content: space-between;
  align-items: center;
`;

const ChatList = styled.div`
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  gap: 7px;
`;

const Msg = styled.div`
  font-size: 12px;
  line-height: 1.4;
  color: ${({ $kind }) => ($kind === 'system' ? 'var(--text-muted)' : 'var(--text)')};

  b {
    color: ${({ $kind }) => ($kind === 'sim' ? 'var(--text-muted)' : 'var(--primary)')};
    font-size: 10px;
    margin-right: 6px;
  }
`;

const ReactBar = styled.div`
  display: flex;
  gap: 4px;
  padding: 6px 10px;
  border-top: 1px solid var(--border);
  font-size: 11px;
  color: var(--text-muted);
  min-height: 28px;
  flex-wrap: wrap;
`;

const Composer = styled.form`
  display: flex;
  gap: 6px;
  padding: 8px 10px 10px;
  border-top: 1px solid var(--border);

  input {
    flex: 1;
    min-width: 0;
    height: 30px;
    padding: 0 10px;
    border: 1px solid var(--border);
    border-radius: 4px;
    background: var(--background);
    color: var(--text);
    font-size: 12px;
  }
`;

const HostBar = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 8px 14px;
  border-top: 1px solid var(--border);
  background: var(--panel-header);
`;

const Banner = styled.div`
  padding: 7px 14px;
  font-size: 11px;
  color: var(--text-secondary);
  background: color-mix(in srgb, var(--sell) 8%, var(--surface));
  border-bottom: 1px solid var(--border);
  line-height: 1.4;
`;

const REACTS = ['🔥', '📈', '📉'];
const SIGNALS = ['COMPRA', 'VENTA', 'NEUTRAL'];

export default function StreamPlayer({
  streamId,
  session,
  onBack,
  onOpenChart,
  onOpenFlow,
  onOpenQuant,
  onOpenIntel,
  onOpenMarkets,
  onAddToNotebook,
}) {
  const [snap, setSnap] = useState(() => snapshotStreams());
  const [draft, setDraft] = useState('');
  const [asAudience, setAsAudience] = useState(false);
  const [camOn, setCamOn] = useState(false);
  const [micOff, setMicOff] = useState(false);
  const [shareOn, setShareOn] = useState(false);
  const [pinDraft, setPinDraft] = useState('');
  const [composer, setComposer] = useState(false);
  const [playingClip, setPlayingClip] = useState(null);
  const videoRef = useRef(null);
  const mediaRef = useRef(null);
  const listRef = useRef(null);
  const lockRef = useRef(0);
  const reactLock = useRef(0);
  const stickRef = useRef(true);

  const stream = useMemo(
    () => snap.streams.find((s) => s.id === streamId) || null,
    [snap, streamId]
  );
  const chat = snap.chat[streamId] || [];
  const reacts = chat.filter((m) => m.kind === 'react').slice(-8);
  const lines = chat.filter((m) => m.kind !== 'react');
  const isHost = Boolean(session?.email && stream?.hostEmail === session.email) && !asAudience;
  const followed = snap.follows.includes(stream?.host);
  const liked = snap.likes.includes(streamId);
  const live = stream?.status === 'live';
  const badge = stream?.status === 'replay' ? 'REPLAY' : IS_DEMO_STREAM || stream?.demo ? 'DEMO LIVE' : 'LIVE';
  const streamClips = useMemo(
    () => (snap.clips || []).filter((c) => c.streamId === streamId).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)),
    [snap, streamId]
  );

  useEffect(() => subscribeStreams(setSnap), []);

  useEffect(() => {
    if (!streamId) return undefined;
    ensureWelcome(streamId);
    bumpViewers(streamId);
    return undefined;
  }, [streamId]);

  useEffect(() => {
    if (!live || stream?.chatMuted) return undefined;
    const id = setInterval(() => seedChatTick(streamId), 10000);
    return () => clearInterval(id);
  }, [live, stream?.chatMuted, streamId]);

  useEffect(() => {
    const el = listRef.current;
    if (el && stickRef.current) el.scrollTop = el.scrollHeight;
  }, [lines.length]);

  const stopMedia = useCallback(() => {
    mediaRef.current?.getTracks().forEach((t) => t.stop());
    mediaRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  useEffect(() => () => stopMedia(), [stopMedia]);

  useEffect(() => {
    if (!isHost || (!camOn && !shareOn)) {
      stopMedia();
      return undefined;
    }
    let cancelled = false;
    (async () => {
      try {
        const media = shareOn
          ? await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false })
          : await navigator.mediaDevices.getUserMedia({ video: true, audio: !micOff });
        if (cancelled) {
          media.getTracks().forEach((t) => t.stop());
          return;
        }
        stopMedia();
        mediaRef.current = media;
        media.getAudioTracks().forEach((t) => {
          t.enabled = !micOff;
        });
        if (videoRef.current) {
          videoRef.current.srcObject = media;
          videoRef.current.muted = true;
          videoRef.current.play?.().catch(() => {});
        }
        media.getVideoTracks()[0]?.addEventListener('ended', () => {
          setShareOn(false);
          setCamOn(false);
        });
      } catch {
        AlertManager.warning('Cámara / pantalla no disponible — se mantiene el desk DEMO');
        setCamOn(false);
        setShareOn(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isHost, camOn, shareOn, micOff, stopMedia]);

  useEffect(() => {
    mediaRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !micOff;
    });
  }, [micOff]);

  if (!stream) {
    return (
      <Shell>
        <Empty>
          <strong>Stream no encontrado</strong>
          Puede haberse cerrado. Vuelve al Live Desk.
          <GhostBtn type="button" onClick={onBack} style={{ marginTop: 10 }}>
            Volver
          </GhostBtn>
        </Empty>
      </Shell>
    );
  }

  const send = (e) => {
    e.preventDefault();
    const now = Date.now();
    if (now - lockRef.current < 400) return;
    lockRef.current = now;
    const res = postChat(streamId, {
      author: session?.name || session?.email || 'viewer',
      text: draft,
    });
    if (!res.ok) {
      AlertManager.warning(res.error || 'No enviado');
      return;
    }
    setDraft('');
  };

  const react = (emoji) => {
    const now = Date.now();
    if (now - reactLock.current < 700) return;
    reactLock.current = now;
    postChat(streamId, { author: session?.name || 'you', text: emoji, kind: 'react' });
  };

  const pick = (sym) => onOpenChart?.(sym);

  const clip = () => {
    const moment = markMoment(streamId, stream.headline || stream.title);
    onAddToNotebook?.({
      symbol: (stream.symbols || [])[0] || '',
      source: 'live',
      setup: stream.kind === 'news' ? 'news' : '',
      tags: ['live', stream.kind].filter(Boolean),
      confluences: stream.kind === 'news' ? ['news', 'live'] : ['live', 'session'],
      title: `${stream.title} · clip ${moment.offsetSec}s`,
      notes: `Clip @ ${moment.offsetSec}s\nHost: ${stream.host}\n${stream.headline || ''}\n${(stream.symbols || []).join(', ')}`,
      why: stream.impact || stream.description || '',
    });
  };

  const highlight30 = () => {
    const res = queueClip({
      streamId,
      durationSec: CLIP_MAX_SEC,
      source: 'last',
      title: `${stream.title} · ${fmtClipDuration(CLIP_MAX_SEC)}`,
      symbol: stream.symbols?.[0] || '',
      tags: stream.tags?.slice(0, 2).join(', ') || '',
    });
    if (!res.ok) {
      AlertManager.warning(res.error || CLIP_OVER_LIMIT_MSG);
      return;
    }
    AlertManager.success('Highlight 30s en process · DEMO');
  };

  const share = async () => {
    const text = `QuantumNeuronalView · Stream ${stream.id} · ${stream.title}`;
    try {
      await navigator.clipboard.writeText(text);
      AlertManager.success('Enlace interno copiado');
    } catch {
      AlertManager.info(text);
    }
  };

  const showLocalVideo = isHost && (camOn || shareOn) && !stream.paused;

  return (
    <Shell>
      <Top>
        <div>
          <h1>
            <GhostBtn type="button" onClick={onBack} aria-label="Volver al Live Desk">
              <ArrowLeft />
            </GhostBtn>
            {stream.title}
            <Chip $tone={badge === 'REPLAY' ? 'muted' : 'warn'}>{badge}</Chip>
            <Chip $tone={stream.kind === 'news' ? 'down' : stream.kind === 'education' ? 'primary' : 'up'}>
              {kindBadge(stream.kind)}
            </Chip>
            {live ? <Chip $tone="up">{fmtViewers(stream.viewers)} watching</Chip> : null}
          </h1>
          <div className="sub">
            {stream.host}
            {live && stream.startedAt ? ` · ${fmtElapsed(stream.startedAt)}` : ''}
            {stream.privacy === 'desk' ? ' · Desk-only' : ''}
          </div>
        </div>
        <div className="actions">
          <GhostBtn type="button" $active={liked} onClick={() => toggleLike(streamId)}>
            <Heart /> {stream.likes || 0}
          </GhostBtn>
          <GhostBtn type="button" $active={followed} onClick={() => toggleFollow(stream.host)}>
            <UserPlus /> {followed ? 'Following' : 'Follow'}
          </GhostBtn>
          <GhostBtn type="button" onClick={share}>
            <Share2 /> Share
          </GhostBtn>
          <GhostBtn
            type="button"
            onClick={() => {
              reportStream(streamId, 'viewer report');
              AlertManager.warning('Reportado en el desk local (sin moderación remota)');
            }}
          >
            <Flag /> Report
          </GhostBtn>
        </div>
      </Top>

      {stream.kind === 'news' && (
        <Banner>
          Noticias de mercado en vivo — contexto para operar, no consejo financiero. Mesas propias de
          QuantumNeuronalView (Macro Wire, Crypto Flash, Earnings Open) — no son partners oficiales de media.
        </Banner>
      )}

      <Grid>
        <StageCol>
          <VideoBox $show={showLocalVideo}>
            <BroadcastStage stream={stream} onPickSymbol={pick} />
            <video ref={videoRef} playsInline autoPlay muted />
            {showLocalVideo ? <span className="local-tag">PREVIEW LOCAL · no llega a viewers</span> : null}
            {stream.paused ? <Paused>PAUSED</Paused> : null}
          </VideoBox>
          <Meta>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
              {stream.description || stream.impact}
            </div>
            {stream.signal ? (
              <Chip $tone={stream.signal === 'COMPRA' ? 'up' : stream.signal === 'VENTA' ? 'down' : 'muted'}>
                Señal del host · {stream.signal} · nunca auto-trade
              </Chip>
            ) : null}
            <TickerRow>
              {(stream.symbols || []).map((sym) => (
                <GhostBtn key={sym} type="button" onClick={() => pick(sym)}>
                  {sym}
                </GhostBtn>
              ))}
              {stream.symbols?.[0] && onOpenFlow && (
                <GhostBtn type="button" onClick={() => onOpenFlow(stream.symbols[0])}>
                  <Waves /> FLOW
                </GhostBtn>
              )}
              {stream.symbols?.[0] && onOpenQuant && (
                <GhostBtn type="button" onClick={() => onOpenQuant(stream.symbols[0])}>
                  <Atom /> QUANT
                </GhostBtn>
              )}
              {onOpenIntel && (
                <GhostBtn type="button" onClick={() => onOpenIntel(stream.symbols?.[0])}>
                  <Radio /> Intel
                </GhostBtn>
              )}
              {onOpenMarkets && (
                <GhostBtn type="button" onClick={() => onOpenMarkets()}>
                  <Globe /> Markets
                </GhostBtn>
              )}
              <GhostBtn type="button" onClick={() => pick(stream.symbols?.[0])}>
                <CandlestickChart /> Chart
              </GhostBtn>
              <GhostBtn type="button" onClick={clip}>
                <BookOpen /> Clip to Notebook
              </GhostBtn>
            </TickerRow>
            <div>
              <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: 0.6, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 8 }}>
                Clips · máx. {CLIP_MAX_SEC}s
              </div>
              <ClipRail
                clips={streamClips}
                onPlay={setPlayingClip}
                empty="Sin highlights. El host puede generar un clip de 5 / 15 / 30s."
              />
            </div>
            <Note>Sin CDN en este build. Un fallo de video no tumba el desk — el stage DEMO sigue visible.</Note>
          </Meta>
        </StageCol>

        <ChatCol>
          <ChatHead>
            Live chat
            {stream.chatMuted ? <Chip $tone="warn">slow / mute</Chip> : <span>{fmtViewers(stream.viewers)}</span>}
          </ChatHead>
          <ChatList
            ref={listRef}
            onScroll={(e) => {
              const el = e.currentTarget;
              stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
            }}
          >
            {lines.length ? (
              lines.map((m) => (
                <Msg key={m.id} $kind={m.kind}>
                  <b>{m.author}</b>
                  {m.text}
                </Msg>
              ))
            ) : (
              <Empty $minH="120px">Sala en silencio. Sé el primero.</Empty>
            )}
          </ChatList>
          <ReactBar>
            {REACTS.map((r) => (
              <GhostBtn key={r} type="button" onClick={() => react(r)} disabled={!live}>
                {r}
              </GhostBtn>
            ))}
            {reacts.map((m) => (
              <span key={m.id}>{m.text}</span>
            ))}
          </ReactBar>
          <Composer onSubmit={send}>
            <input
              value={draft}
              maxLength={240}
              disabled={!live || stream.chatMuted}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={stream.chatMuted ? 'Chat muteado por el host' : 'Mensaje…'}
            />
            <GhostBtn type="submit" disabled={!live}>
              <Send />
            </GhostBtn>
          </Composer>
        </ChatCol>
      </Grid>

      {Boolean(session?.email && stream.hostEmail === session.email) && (
        <HostBar>
          <Chip $tone="primary">{asAudience ? 'Viewer' : 'Host'}</Chip>
          <GhostBtn type="button" $active={asAudience} onClick={() => setAsAudience((v) => !v)}>
            Ver como audiencia
          </GhostBtn>
          {!asAudience && (
            <>
              <GhostBtn type="button" onClick={() => setComposer(true)}>
                <Scissors /> Generar clip
              </GhostBtn>
              <GhostBtn type="button" onClick={highlight30}>
                Highlight 30s
              </GhostBtn>
            </>
          )}
          {!asAudience && live && (
            <>
              <GhostBtn type="button" onClick={() => updateStream(streamId, { paused: !stream.paused })}>
                {stream.paused ? <Play /> : <Pause />} {stream.paused ? 'Resume' : 'Pause'}
              </GhostBtn>
              <GhostBtn type="button" $active={camOn} onClick={() => { setShareOn(false); setCamOn((v) => !v); }}>
                {camOn ? <Video /> : <VideoOff />} Cam
              </GhostBtn>
              <GhostBtn type="button" $active={micOff} onClick={() => setMicOff((v) => !v)}>
                {micOff ? <MicOff /> : <Mic />} Mic
              </GhostBtn>
              <GhostBtn type="button" $active={shareOn} onClick={() => { setCamOn(false); setShareOn((v) => !v); }}>
                <MonitorUp /> Screen
              </GhostBtn>
              <GhostBtn
                type="button"
                $active={stream.chatMuted}
                onClick={() => updateStream(streamId, { chatMuted: !stream.chatMuted })}
              >
                <VolumeX /> Mute chat
              </GhostBtn>
              {SIGNALS.map((sig) => (
                <GhostBtn
                  key={sig}
                  type="button"
                  $active={stream.signal === sig}
                  onClick={() => updateStream(streamId, { signal: sig })}
                >
                  {sig}
                </GhostBtn>
              ))}
              <input
                value={pinDraft}
                onChange={(e) => setPinDraft(e.target.value)}
                placeholder="Pin AAPL"
                maxLength={12}
                style={{
                  height: 26,
                  width: 88,
                  padding: '0 8px',
                  border: '1px solid var(--border)',
                  borderRadius: 4,
                  background: 'var(--background)',
                  color: 'var(--text)',
                  fontSize: 11,
                }}
              />
              <GhostBtn
                type="button"
                onClick={() => {
                  const sym = pinDraft.trim().toUpperCase();
                  if (!sym) return;
                  const symbols = [sym, ...(stream.symbols || []).filter((x) => x !== sym)].slice(0, 6);
                  updateStream(streamId, { symbols, headline: stream.headline || `Pinned ${sym}` });
                  setPinDraft('');
                  AlertManager.success(`Pinned ${sym}`);
                }}
              >
                Pin symbol
              </GhostBtn>
              <GhostBtn
                type="button"
                onClick={() => {
                  markMoment(streamId, 'Host mark');
                  AlertManager.success('Moment marcado');
                }}
              >
                Mark moment
              </GhostBtn>
              <GhostBtn
                type="button"
                onClick={() => {
                  stopMedia();
                  endStream(streamId);
                  AlertManager.info('Live cerrado → REPLAY');
                  onBack?.();
                }}
              >
                <Square /> End stream
              </GhostBtn>
            </>
          )}
        </HostBar>
      )}
      {composer && stream && (
        <ClipComposer stream={stream} onClose={() => setComposer(false)} />
      )}
      {playingClip && (
        <ClipPlayer clip={playingClip} onClose={() => setPlayingClip(null)} onOpenChart={onOpenChart} />
      )}
    </Shell>
  );
}
