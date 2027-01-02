import React, { useCallback, useEffect, useMemo, useState } from 'react';
import styled from 'styled-components';
import { Clock, Newspaper, RefreshCw } from 'lucide-react';
import api from '../../utils/api';
import { ErrorCenter, NewsSkeleton, StatusBanner } from '../common/LoadState';
import OpenbbNewsStrip from '../Intel/OpenbbNewsStrip';

/**
 * Live market news via backend RSS proxy (/api/news):
 * Cointelegraph, Decrypt, CoinDesk, BBC Business, CNBC — server RSS proxy,
 * no API key and no CORS issues. Cached 5 min in backend.
 */

const Wrap = styled.div`
  padding: 0;
  height: 100%;
  overflow-y: auto;
  background: var(--background);
`;

const Head = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 14px;
  background: var(--surface);
  border-bottom: 1px solid var(--border);
  position: sticky;
  top: 0;
  z-index: 5;

  h1 {
    font-size: 14px;
    font-weight: 700;
    display: flex;
    align-items: center;
    gap: 8px;
  }
`;

const SrcChip = styled.span`
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.3px;
  padding: 3px 7px;
  border-radius: 3px;
  color: ${({ $live }) => ($live ? 'var(--buy)' : 'var(--warning)')};
  border: 1px solid currentColor;
`;

const Filters = styled.div`
  display: flex;
  gap: 4px;
  padding: 8px 14px;
  border-bottom: 1px solid var(--border);
  background: var(--surface);
  overflow-x: auto;
`;

const FilterBtn = styled.button`
  height: 24px;
  padding: 0 10px;
  border: 1px solid ${({ $active }) => ($active ? 'var(--primary)' : 'var(--border)')};
  border-radius: 3px;
  background: ${({ $active }) =>
    $active ? 'color-mix(in srgb, var(--primary) 16%, transparent)' : 'transparent'};
  color: ${({ $active }) => ($active ? 'var(--primary)' : 'var(--text-muted)')};
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;

  &:hover { color: var(--text); }
`;

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 12px;
  padding: 14px;
`;

const Hero = styled.a`
  grid-column: 1 / -1;
  display: grid;
  grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr);
  min-height: 220px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 6px;
  overflow: hidden;
  text-decoration: none;
  color: var(--text);
  transition: border-color 120ms ease;

  &:hover { border-color: var(--primary); }

  @media (max-width: 768px) {
    grid-template-columns: 1fr;
  }
`;

const HeroImg = styled.div`
  background-image: url(${({ $src }) => $src});
  background-size: cover;
  background-position: center;
  min-height: 200px;
  position: relative;

  &::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(90deg, transparent 60%, var(--surface));
  }

  @media (max-width: 768px) {
    &::after {
      background: linear-gradient(180deg, transparent 55%, var(--surface));
    }
  }
`;

const HeroBody = styled.div`
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  justify-content: center;

  .kicker {
    font-size: 10px;
    font-weight: 700;
    color: var(--primary);
    text-transform: uppercase;
    letter-spacing: 0.6px;
  }

  h2 {
    font-size: 18px;
    font-weight: 700;
    line-height: 1.3;
  }

  p {
    font-size: 12px;
    color: var(--text-secondary);
    line-height: 1.5;
    display: -webkit-box;
    -webkit-line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
`;

const Card = styled.a`
  display: flex;
  flex-direction: column;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 6px;
  overflow: hidden;
  text-decoration: none;
  color: var(--text);
  transition: border-color 120ms ease, transform 120ms ease;

  &:hover {
    border-color: var(--primary);
  }
`;

const CardImg = styled.div`
  height: 140px;
  background-image: url(${({ $src }) => $src});
  background-size: cover;
  background-position: center;
  background-color: var(--surface-light);
`;

const CardBody = styled.div`
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex: 1;

  h3 {
    font-size: 13px;
    font-weight: 600;
    line-height: 1.35;
    display: -webkit-box;
    -webkit-line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
`;

const Meta = styled.div`
  margin-top: auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 10px;
  color: var(--text-muted);

  .src {
    font-weight: 700;
    color: var(--text-secondary);
    text-transform: uppercase;
    letter-spacing: 0.3px;
  }

  .time {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
`;

const Impact = styled.span`
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.4px;
  text-transform: uppercase;
  padding: 2px 6px;
  border-radius: 3px;
  border: 1px solid currentColor;
  color: ${({ $tone }) =>
    $tone === 'down' ? 'var(--sell)' : $tone === 'warn' ? 'var(--warning)' : 'var(--text-muted)'};
`;

const FALLBACK_COVERS = [
  'linear-gradient(135deg, #14213D, #2962FF)',
  'linear-gradient(135deg, #1A1E29, #26A69A)',
  'linear-gradient(135deg, #1F1B2E, #EF5350)',
];

const CATEGORIES = ['All', 'BTC', 'ETH', 'Oil', 'USD', 'Crypto', 'Trading', 'Market', 'Regulation'];

/** Keyword proxy — labeled as estimado, never claimed as a model. */
function estimateImpact(title = '') {
  const t = String(title).toLowerCase();
  if (/(sec|ban|hack|etf|fed|rate|crash|halt|liquidation|war|sanction)/.test(t)) {
    return { label: 'Alto', tone: 'down' };
  }
  if (/(bitcoin|ethereum|breakout|rally|partnership|upgrade|listing)/.test(t)) {
    return { label: 'Medio', tone: 'warn' };
  }
  return { label: 'Bajo', tone: 'muted' };
}

const timeAgo = (ts) => {
  const mins = Math.max(1, Math.round((Date.now() / 1000 - ts) / 60));
  if (mins < 60) return `${mins}m`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  return `${Math.round(hrs / 24)}d`;
};

export default function NewsSection() {
  const [articles, setArticles] = useState([]);
  const [status, setStatus] = useState('loading'); // loading | live | error
  const [filter, setFilter] = useState('All');
  const [errorMsg, setErrorMsg] = useState('');

  const load = useCallback(async (signal) => {
    // Keep existing articles visible during refresh (no full-page flash)
    setStatus((prev) => (prev === 'live' ? 'live' : 'loading'));
    setErrorMsg('');
    try {
      const res = await api.get('/news', { signal });
      const items = (res.data?.articles || []).map((a) => ({
        ...a,
        categories: `${a.title || ''} ${a.body || ''}`,
      }));
      if (items.length) {
        setArticles(items);
        setStatus('live');
      } else {
        setStatus('error');
        setErrorMsg('Feed vacío — reintenta');
      }
    } catch (err) {
      if (err?.code === 'ERR_CANCELED' || err?.name === 'CanceledError') return;
      setStatus('error');
      setErrorMsg('News API offline — reintenta');
    }
  }, []);

  useEffect(() => {
    const abort = new AbortController();
    load(abort.signal);
    const id = setInterval(() => load(), 5 * 60 * 1000);
    return () => {
      abort.abort();
      clearInterval(id);
    };
  }, [load]);

  const filtered = useMemo(() => {
    if (filter === 'All') return articles;
    const f = filter.toUpperCase();
    const aliases = {
      CRYPTO: ['CRYPTO', 'BITCOIN', 'ETHEREUM', 'BTC', 'ETH', 'COIN', 'TOKEN', 'BLOCKCHAIN'],
      OIL: ['OIL', 'CRUDE', 'WTI', 'BRENT', 'PETROLEUM', 'OPEC'],
      USD: ['USD', 'DOLLAR', 'FED', 'TREASURY', 'FX', 'FOREX', 'DXY'],
    };
    const keys = aliases[f] || [f];
    return articles.filter((a) => {
      const blob = `${a.categories || ''} ${a.source || ''}`.toUpperCase();
      return keys.some((k) => blob.includes(k));
    });
  }, [articles, filter]);

  const [hero, ...rest] = filtered;

  return (
    <Wrap>
      <OpenbbNewsStrip />
      <Head>
        <h1>
          <Newspaper size={16} color="var(--primary)" />
          Market News
        </h1>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <SrcChip $live={false}>
            {status === 'live' ? 'RSS · DELAYED' : status === 'loading' ? 'Loading' : 'Feed error'}
          </SrcChip>
          <FilterBtn onClick={() => load()} title="Refresh">
            <RefreshCw size={12} />
          </FilterBtn>
        </div>
      </Head>

      {status === 'error' && (
        <StatusBanner tone="error" message={errorMsg || 'Feed error'} onRetry={() => load()} />
      )}

      <Filters>
        {CATEGORIES.map((c) => (
          <FilterBtn key={c} $active={filter === c} onClick={() => setFilter(c)}>
            {c}
          </FilterBtn>
        ))}
      </Filters>

      {status === 'loading' && !articles.length && <NewsSkeleton />}

      {status === 'error' && !articles.length && (
        <ErrorCenter message={errorMsg || 'No se pudo cargar el wire de noticias'} onRetry={() => load()} />
      )}

      <Grid>
        {hero && (
          <Hero href={hero.url} target="_blank" rel="noreferrer">
            <HeroImg $src={hero.image} style={!hero.image ? { backgroundImage: FALLBACK_COVERS[0] } : undefined} />
            <HeroBody>
              <span className="kicker">
                Top story · {hero.source} · impacto estimado {estimateImpact(hero.title).label}
              </span>
              <h2>{hero.title}</h2>
              <p>{hero.body}</p>
              <Meta>
                <span className="time">
                  <Clock size={11} /> hace {timeAgo(hero.published)}
                </span>
                <Impact $tone={estimateImpact(hero.title).tone} title="Proxy por palabras clave, no un modelo de mercado">
                  Impacto {estimateImpact(hero.title).label}
                </Impact>
              </Meta>
            </HeroBody>
          </Hero>
        )}

        {rest.map((a, i) => (
          <Card key={a.id} href={a.url} target="_blank" rel="noreferrer">
            <CardImg
              $src={a.image}
              style={!a.image ? { backgroundImage: FALLBACK_COVERS[i % 3] } : undefined}
            />
            <CardBody>
              <h3>{a.title}</h3>
              <Meta>
                <span className="src">{a.source}</span>
                <Impact $tone={estimateImpact(a.title).tone} title="Proxy por palabras clave, no un modelo de mercado">
                  {estimateImpact(a.title).label}
                </Impact>
              </Meta>
            </CardBody>
          </Card>
        ))}

      </Grid>
    </Wrap>
  );
}
