import React, { useEffect, useMemo, useState } from 'react';
import styled from 'styled-components';
import { Radio, Search, Video, X } from 'lucide-react';
import StreamPlayer from './StreamPlayer';
import GoLiveWizard from './GoLiveWizard';
import ClipRail from './ClipRail';
import ClipPlayer from './ClipPlayer';
import { Page, PageHead, Body, Chip, GhostBtn, Empty, Note } from '../common/PageShell';
import { LoadingCenter, ErrorCenter } from '../common/LoadState';
import { loadDeskWatchlist } from '../../utils/deskWatchlist';
import { loadSession } from '../../utils/session';
import { useDeskAuth } from '../../context/DeskAuth';
import {
  snapshotStreams,
  subscribeStreams,
  filterStreams,
  consumeWatchLive,
  pickWatchTarget,
  CATEGORIES,
  KINDS,
  fmtViewers,
  kindBadge,
  IS_DEMO_STREAM,
} from '../../utils/streamStore';

const Hero = styled.div`
  display: flex;
  gap: 10px;
  overflow-x: auto;
  padding-bottom: 4px;
  scroll-snap-type: x mandatory;

  &::-webkit-scrollbar { height: 4px; }
`;

const HeroCard = styled.button`
  flex: 0 0 min(340px, 86vw);
  scroll-snap-align: start;
  text-align: left;
  border: 1px solid ${({ $news }) => ($news ? 'color-mix(in srgb, var(--sell) 40%, var(--border))' : 'var(--border)')};
  border-radius: 6px;
  background: var(--surface);
  padding: 0;
  cursor: pointer;
  overflow: hidden;
  min-width: 0;

  &:hover { border-color: var(--primary); }

  .thumb {
    height: 108px;
    background: ${({ $news }) =>
      $news
        ? 'linear-gradient(135deg, #1a0c0e, #0B0E11 55%, color-mix(in srgb, var(--primary) 18%, #0B0E11))'
        : 'linear-gradient(135deg, #0B0E11, color-mix(in srgb, var(--primary) 22%, #0B0E11))'};
    padding: 10px 12px;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    gap: 4px;
  }
  .hl {
    font-size: 13px;
    font-weight: 800;
    color: var(--text);
    line-height: 1.25;
  }
  .meta {
    padding: 8px 12px 10px;
    font-size: 11px;
    color: var(--text-secondary);
    display: flex;
    justify-content: space-between;
    gap: 8px;
  }
`;

const NewsStrip = styled.div`
  border: 1px solid color-mix(in srgb, var(--sell) 35%, var(--border));
  border-radius: 6px;
  overflow: hidden;
  background: var(--surface);
`;

const Breaking = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
  background: color-mix(in srgb, var(--sell) 12%, var(--surface));
  font-size: 11px;
  flex-wrap: wrap;

  .tag {
    font-size: 9px;
    font-weight: 800;
    letter-spacing: 1px;
    color: #fff;
    background: var(--sell);
    padding: 2px 7px;
    border-radius: 2px;
  }
  .hl { font-weight: 800; color: var(--text); }
`;

const NewsBody = styled.div`
  padding: 10px 12px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 12px;
  color: var(--text-secondary);
  line-height: 1.45;
`;

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: 10px;
`;

const StreamCard = styled.button`
  text-align: left;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--surface);
  padding: 0;
  cursor: pointer;
  min-width: 0;
  overflow: hidden;

  &:hover { border-color: var(--primary); }

  .thumb {
    height: 92px;
    background: var(--panel-header);
    padding: 10px 12px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .title {
    font-size: 13px;
    font-weight: 800;
    color: var(--text);
    line-height: 1.3;
  }
  .foot {
    padding: 8px 12px 10px;
    font-size: 11px;
    color: var(--text-secondary);
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
    align-items: center;
  }
`;

const InfoBar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--border);
  background: color-mix(in srgb, var(--warning) 8%, var(--surface));
  font-size: 11px;
  color: var(--text-secondary);
  flex-wrap: wrap;
  line-height: 1.4;
`;

const Controls = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
`;

const SearchBox = styled.label`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 8px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--background);
  min-width: 200px;
  flex: 1;

  svg { width: 13px; height: 13px; color: var(--text-muted); }
  input {
    flex: 1;
    min-width: 0;
    border: none;
    background: transparent;
    color: var(--text);
    font-size: 12px;
    outline: none;
  }
`;

const SectionTitle = styled.h2`
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.7px;
  text-transform: uppercase;
  color: var(--text-muted);
  margin: 6px 0 0;
`;

function CardInner({ s, compact, clipCount }) {
  return (
    <>
      <div className="thumb">
        <div className="row" style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
          <Chip $tone={s.status === 'live' ? 'warn' : 'muted'}>
            {s.status === 'live' ? (IS_DEMO_STREAM || s.demo ? 'DEMO LIVE' : 'LIVE') : s.status === 'upcoming' ? 'UPCOMING' : 'REPLAY'}
          </Chip>
          <Chip $tone={s.kind === 'news' ? 'down' : s.kind === 'education' ? 'primary' : 'up'}>{kindBadge(s.kind)}</Chip>
          {clipCount > 0 ? <Chip $tone="primary">{clipCount} clips</Chip> : null}
        </div>
        <div className="title">{compact ? s.headline || s.title : s.title}</div>
      </div>
      <div className={compact ? 'meta' : 'foot'}>
        {compact ? (
          <>
            <span>{s.host}</span>
            <span>{fmtViewers(s.viewers)}</span>
          </>
        ) : (
          <>
            <div>
              {s.host}
              {s.status === 'live' ? ` · ${fmtViewers(s.viewers)}` : ''}
            </div>
            <div className="row">
              {(s.tags || []).slice(0, 3).map((t) => (
                <Chip key={t}>{t}</Chip>
              ))}
              {(s.symbols || []).slice(0, 3).map((t) => (
                <Chip key={t} $tone="primary">
                  {t}
                </Chip>
              ))}
            </div>
          </>
        )}
      </div>
    </>
  );
}

export default function StreamDesk({
  onOpenChart,
  onOpenFlow,
  onOpenQuant,
  onOpenIntel,
  onOpenMarkets,
  onAddToNotebook,
}) {
  const session = loadSession();
  const { requestUpgrade } = useDeskAuth();
  const [snap, setSnap] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [activeId, setActiveId] = useState(null);
  const [wizard, setWizard] = useState(false);
  const [playingClip, setPlayingClip] = useState(null);

  const load = () => {
    try {
      setSnap(snapshotStreams());
      setError('');
    } catch (e) {
      setError(e?.message || 'No se pudo leer el catálogo');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(load, 80);
    const unsub = subscribeStreams((next) => setSnap(next));
    return () => {
      clearTimeout(t);
      unsub();
    };
  }, []);

  useEffect(() => {
    const apply = () => {
      const pending = consumeWatchLive();
      if (!pending) return;
      const target = pickWatchTarget(pending);
      if (target) setActiveId(target.id);
    };
    apply();
    window.addEventListener('qnv:stream-pending', apply);
    return () => window.removeEventListener('qnv:stream-pending', apply);
  }, []);

  const streams = useMemo(() => snap?.streams || [], [snap]);
  const lives = useMemo(() => {
    const email = session?.email;
    return streams.filter((s) => {
      if (s.status !== 'live') return false;
      if (s.privacy === 'desk' && s.hostEmail !== email) return false;
      return true;
    });
  }, [streams, session?.email]);
  const newsLives = lives.filter((s) => s.kind === 'news');
  const leadNews = newsLives[0];
  const watchHits = useMemo(() => {
    const set = new Set(loadDeskWatchlist().map((w) => String(w.symbol).toUpperCase()));
    if (!set.size) return [];
    return lives.filter((st) => (st.symbols || []).some((x) => set.has(String(x).toUpperCase())));
  }, [lives]);

  const filtered = useMemo(
    () => filterStreams(streams, { query, kind, category, status, viewerEmail: session?.email }),
    [streams, query, kind, category, status, session?.email]
  );

  const traders = filtered.filter((s) => s.kind === 'trader' && s.status === 'live');
  const news = filtered.filter((s) => s.kind === 'news' && s.status === 'live');
  const upcoming = filtered.filter((s) => s.status === 'upcoming');
  const replays = filtered.filter((s) => s.status === 'replay');
  const hero = (kind || category || status || query ? filtered.filter((s) => s.status === 'live') : lives).slice(0, 8);
  const clipCounts = useMemo(() => {
    const map = {};
    (snap?.clips || []).forEach((c) => {
      map[c.streamId] = (map[c.streamId] || 0) + 1;
    });
    return map;
  }, [snap]);
  const recent = useMemo(() => {
    const q = String(query || '').trim().toLowerCase();
    return (snap?.clips || [])
      .slice()
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
      .filter((c) => {
        if (kind && c.kind !== kind) return false;
        if (!q) return true;
        const blob = `${c.title} ${c.host} ${c.symbol || ''} ${(c.tags || []).join(' ')}`.toLowerCase();
        return blob.includes(q);
      })
      .slice(0, 12);
  }, [snap, query, kind]);

  if (activeId) {
    return (
      <Page style={{ overflow: 'hidden' }}>
        <StreamPlayer
          streamId={activeId}
          session={session}
          onBack={() => setActiveId(null)}
          onOpenChart={onOpenChart}
          onOpenFlow={onOpenFlow}
          onOpenQuant={onOpenQuant}
          onOpenIntel={onOpenIntel}
          onOpenMarkets={onOpenMarkets}
          onAddToNotebook={onAddToNotebook}
        />
      </Page>
    );
  }

  return (
    <Page>
      <PageHead
        icon={Video}
        kicker="Live"
        title="STREAM · Market Broadcast"
        subtitle="Qué: traders y clips ≤ 30s (DEMO LIVE). Acción: abre el símbolo en Chart, FLOW, QUANT o Notebook."
      >
        <Chip $tone="warn">DEMO LIVE</Chip>
        <Chip $tone="up">{lives.length} on air</Chip>
        <Chip $tone="primary">{recent.filter((c) => c.status === 'ready').length} clips</Chip>
        <GhostBtn
          type="button"
          $active
          onClick={() => {
            if (requestUpgrade('golive')) return;
            setWizard(true);
          }}
        >
          <Radio /> Go Live
        </GhostBtn>
      </PageHead>

      {IS_DEMO_STREAM && (
        <InfoBar>
          Modo DEMO LIVE: catálogo + chat locales. Cámara/pantalla = preview del host. TODO(provider): LiveKit / Mux / IVS / Cloudflare Stream.
        </InfoBar>
      )}

      {watchHits.length > 0 && (
        <InfoBar>
          <span>Tu watchlist tiene live activo: {watchHits.map((s) => s.symbols?.[0] || s.title).join(', ')}</span>
          <GhostBtn type="button" onClick={() => setActiveId(watchHits[0].id)}>
            Ver
          </GhostBtn>
        </InfoBar>
      )}

      <Body>
        <Controls>
          <SearchBox>
            <Search />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar host, ticker, headline…"
              aria-label="Buscar streams"
            />
            {query ? (
              <button type="button" onClick={() => setQuery('')} aria-label="Limpiar" style={{ border: 0, background: 'none', color: 'inherit', cursor: 'pointer' }}>
                <X size={12} />
              </button>
            ) : null}
          </SearchBox>
          <GhostBtn type="button" $active={!kind} onClick={() => setKind('')}>
            Todos
          </GhostBtn>
          {KINDS.map((k) => (
            <GhostBtn key={k.id} type="button" $active={kind === k.id} onClick={() => setKind(k.id)}>
              {k.label}
            </GhostBtn>
          ))}
          {CATEGORIES.map((c) => (
            <GhostBtn key={c.id} type="button" $active={category === c.id} onClick={() => setCategory(category === c.id ? '' : c.id)}>
              {c.label}
            </GhostBtn>
          ))}
          <GhostBtn type="button" $active={status === 'upcoming'} onClick={() => setStatus(status === 'upcoming' ? '' : 'upcoming')}>
            Upcoming
          </GhostBtn>
          <GhostBtn type="button" $active={status === 'replay'} onClick={() => setStatus(status === 'replay' ? '' : 'replay')}>
            Replay
          </GhostBtn>
        </Controls>

        {loading && <LoadingCenter message="Cargando Live Desk…" minH="180px" />}
        {!loading && error && <ErrorCenter message={error} onRetry={load} />}

        {!loading && !error && leadNews && (
          <NewsStrip>
            <Breaking>
              <span className="tag">{leadNews.urgency || 'NEWS'}</span>
              <span className="hl">{leadNews.headline || leadNews.title}</span>
              <Chip $tone="warn">DEMO LIVE</Chip>
              <span style={{ marginLeft: 'auto', fontSize: 11 }}>{leadNews.host}</span>
            </Breaking>
            <NewsBody>
              <div>{leadNews.impact || leadNews.description}</div>
              <Note>Noticias de mercado en vivo — contexto para operar, no consejo financiero.</Note>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {(leadNews.symbols || []).map((sym) => (
                  <GhostBtn key={sym} type="button" onClick={() => onOpenChart?.(sym)}>
                    {sym}
                  </GhostBtn>
                ))}
                <GhostBtn type="button" onClick={() => setActiveId(leadNews.id)}>
                  <Video /> Watch news live
                </GhostBtn>
                {onOpenIntel && (
                  <GhostBtn type="button" onClick={() => onOpenIntel(leadNews.symbols?.[0])}>
                    Open in Intel
                  </GhostBtn>
                )}
                {onOpenMarkets && (
                  <GhostBtn type="button" onClick={() => onOpenMarkets()}>
                    Markets
                  </GhostBtn>
                )}
                {leadNews.symbols?.[0] && (
                  <GhostBtn type="button" onClick={() => onOpenChart?.(leadNews.symbols[0])}>
                    Chart
                  </GhostBtn>
                )}
              </div>
            </NewsBody>
          </NewsStrip>
        )}

        {!loading && !error && (
          <>
            <SectionTitle>LIVE NOW</SectionTitle>
            {hero.length ? (
              <Hero>
                {hero.map((s) => (
                  <HeroCard key={s.id} type="button" $news={s.kind === 'news'} onClick={() => setActiveId(s.id)}>
                    <CardInner s={s} compact clipCount={clipCounts[s.id] || 0} />
                  </HeroCard>
                ))}
              </Hero>
            ) : (
              <Empty $minH="100px">
                <strong>Nadie en vivo con este filtro</strong>
                Mira los clips de abajo o abre el desk con Go Live.
              </Empty>
            )}

            <SectionTitle>Clips recientes · máx. 30s</SectionTitle>
            <ClipRail
              clips={recent}
              onPlay={setPlayingClip}
              empty="Aún no hay highlights. En un live: Generar clip o Highlight 30s. Al cerrar el live se crea un preview de 15s."
            />

            <SectionTitle>Trader Lives</SectionTitle>
            {traders.length ? (
              <Grid>
                {traders.map((s) => (
                  <StreamCard key={s.id} type="button" onClick={() => setActiveId(s.id)}>
                    <CardInner s={s} clipCount={clipCounts[s.id] || 0} />
                  </StreamCard>
                ))}
              </Grid>
            ) : (
              <Empty $minH="100px">Sin trader lives en este filtro.</Empty>
            )}

            <SectionTitle>News & Macro Live</SectionTitle>
            {news.length ? (
              <Grid>
                {news.map((s) => (
                  <StreamCard key={s.id} type="button" onClick={() => setActiveId(s.id)}>
                    <CardInner s={s} clipCount={clipCounts[s.id] || 0} />
                  </StreamCard>
                ))}
              </Grid>
            ) : (
              <Empty $minH="100px">Sin news desks en vivo con este filtro.</Empty>
            )}

            <SectionTitle>Upcoming</SectionTitle>
            {upcoming.length ? (
              <Grid>
                {upcoming.map((s) => (
                  <StreamCard key={s.id} type="button" onClick={() => setActiveId(s.id)}>
                    <CardInner s={s} clipCount={clipCounts[s.id] || 0} />
                  </StreamCard>
                ))}
              </Grid>
            ) : (
              <Empty $minH="80px">Nada programado.</Empty>
            )}

            <SectionTitle>Replay / VODs</SectionTitle>
            {replays.length ? (
              <Grid>
                {replays.map((s) => (
                  <StreamCard key={s.id} type="button" onClick={() => setActiveId(s.id)}>
                    <CardInner s={s} clipCount={clipCounts[s.id] || 0} />
                  </StreamCard>
                ))}
              </Grid>
            ) : (
              <Empty $minH="80px">Sin archivos aún. Cierra un live para generar REPLAY.</Empty>
            )}
          </>
        )}
      </Body>

      {wizard && (
        <GoLiveWizard
          session={session}
          onClose={() => setWizard(false)}
          onStarted={(st) => {
            setWizard(false);
            setActiveId(st.id);
          }}
        />
      )}
      {playingClip && (
        <ClipPlayer clip={playingClip} onClose={() => setPlayingClip(null)} onOpenChart={onOpenChart} />
      )}
    </Page>
  );
}
