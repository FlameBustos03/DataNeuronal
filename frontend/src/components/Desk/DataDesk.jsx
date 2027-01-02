import React, { useEffect, useState } from 'react';
import styled from 'styled-components';
import { Activity, RefreshCw, Wifi, ShieldAlert } from 'lucide-react';
import { getReliabilitySnapshot, clearReliableCache, FeedStatus } from '../../utils/reliableClient';
import { PROVIDERS, useFinnhubAvailable } from '../../utils/providers';
import { MODULE_PROVIDERS, badgeTone } from '../../utils/apiHealth';
import { listConfluence } from '../../utils/confluenceBus';
import { useConnectionStatus } from '../../hooks/useConnectionStatus';
import { LIVE_SYMBOLS } from '../../utils/universe';
import { Page, PageHead, Body, Chip, GhostBtn, Note, Card, CardHead, CardBody } from '../common/PageShell';
import { StatusBanner } from '../common/LoadState';
import { formatLocalTime } from '../../utils/localTime';

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: 10px;
`;

const Row = styled.div`
  display: flex;
  justify-content: space-between;
  gap: 10px;
  padding: 6px 0;
  border-bottom: 1px solid color-mix(in srgb, var(--border) 60%, transparent);
  font-size: 11px;
  min-width: 0;
  &:last-child { border-bottom: none; }
  .k { color: var(--text-muted); }
  .v {
    font-family: var(--font-family-mono);
    text-align: right;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`;

export default function DataDesk() {
  const finnhubAvailable = useFinnhubAvailable();
  const feed = useConnectionStatus();
  const [snap, setSnap] = useState(() => getReliabilitySnapshot());

  useEffect(() => {
    const id = setInterval(() => setSnap(getReliabilitySnapshot()), 4000);
    return () => clearInterval(id);
  }, []);

  const refresh = () => {
    clearReliableCache();
    setSnap(getReliabilitySnapshot());
  };

  const openCircuits = (snap.circuits || []).filter((c) => c.open);

  return (
    <Page>
      <PageHead
        icon={Activity}
        kicker="Desk"
        title="Data · API Health"
        subtitle="Qué: honestidad del feed. Qué importa: LIVE / DELAYED / DOWN / FALLBACK. Un módulo caído no tumba el desk."
      >
        <Chip $tone={feed.status === 'LIVE' || feed.status === 'live' ? 'up' : 'warn'}>
          {feed.status || FeedStatus.CHECKING}
        </Chip>
        <Chip $tone={finnhubAvailable ? 'warn' : 'muted'}>
          Finnhub {finnhubAvailable ? 'ON · DELAYED' : 'OFF'}
        </Chip>
        <GhostBtn type="button" onClick={refresh} title="Limpia cache de reliability y reintenta">
          <RefreshCw /> Reconnect cache
        </GhostBtn>
      </PageHead>

      {openCircuits.length > 0 && (
        <StatusBanner
          tone="warn"
          message={`Circuit breaker abierto: ${openCircuits.map((c) => c.host).join(', ')}`}
        />
      )}

      <Body>
        <Grid>
          {PROVIDERS.map((p) => (
            <Card key={p.id}>
              <CardHead>
                <Wifi size={13} /> {p.label}
                <Chip $tone={p.badge === 'LIVE' ? 'up' : p.badge.includes('DEMO') ? 'warn' : 'muted'} style={{ marginLeft: 'auto' }}>
                  {p.badge}
                </Chip>
              </CardHead>
              <CardBody>
                <Row>
                  <span className="k">Rol</span>
                  <span className="v">{p.role}</span>
                </Row>
                <Row>
                  <span className="k">Decisión</span>
                  <span className="v">{p.decision}</span>
                </Row>
                <Row>
                  <span className="k">Auth</span>
                  <span className="v">{p.auth}</span>
                </Row>
                <p style={{ margin: '8px 0 0', fontSize: 11, color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                  {p.why}
                </p>
              </CardBody>
            </Card>
          ))}
        </Grid>

        <Card style={{ marginTop: 12 }}>
          <CardHead>
            <ShieldAlert size={13} /> Reliability layer
          </CardHead>
          <CardBody>
            <Row>
              <span className="k">Cache entries</span>
              <span className="v">{snap.cacheEntries}</span>
            </Row>
            <Row>
              <span className="k">Circuits</span>
              <span className="v">{(snap.circuits || []).length || 'none open'}</span>
            </Row>
            <Row>
              <span className="k">LIVE symbols (Binance)</span>
              <span className="v">{LIVE_SYMBOLS.length}</span>
            </Row>
            <Row>
              <span className="k">Backend ping</span>
              <span className="v">{feed.detail?.api || '—'}</span>
            </Row>
            <Row>
              <span className="k">Binance ping</span>
              <span className="v">{feed.detail?.binance || '—'}</span>
            </Row>
            <Row>
              <span className="k">Latencia API</span>
              <span className="v">{feed.detail?.apiMs != null ? `${feed.detail.apiMs} ms` : '—'}</span>
            </Row>
            <Row>
              <span className="k">Latencia Binance</span>
              <span className="v">{feed.detail?.binanceMs != null ? `${feed.detail.binanceMs} ms` : '—'}</span>
            </Row>
            <Row>
              <span className="k">Last confluence tick</span>
              <span className="v">
                {(() => {
                  const last = listConfluence()[0];
                  return last
                    ? `${last.symbol} ${last.action} · ${formatLocalTime(last.updatedAt)}`
                    : '—';
                })()}
              </span>
            </Row>
            <Row>
              <span className="k">Last probe</span>
              <span className="v">
                {feed.detail?.lastProbe ? formatLocalTime(feed.detail.lastProbe) : '—'}
              </span>
            </Row>
          </CardBody>
        </Card>

        <Card style={{ marginTop: 12 }}>
          <CardHead>
            <Activity size={13} /> Qué módulo usa qué API
          </CardHead>
          <CardBody>
            {MODULE_PROVIDERS.map((m) => (
              <Row key={m.module}>
                <span className="k">{m.module}</span>
                <span className="v">
                  <Chip $tone={badgeTone(m.badge)} style={{ marginRight: 6 }}>
                    {m.badge}
                  </Chip>
                  {m.uses}
                </span>
              </Row>
            ))}
          </CardBody>
        </Card>

        <Note>
          Crypto tape = Binance público. ETFs y equities = Yahoo DELAYED vía el backend;
          Finnhub es un overlay opcional. Las velas del chart de esos tickers también son
          DELAYED. Nunca inventamos un last de SPY y lo pintamos LIVE.
        </Note>
      </Body>
    </Page>
  );
}
