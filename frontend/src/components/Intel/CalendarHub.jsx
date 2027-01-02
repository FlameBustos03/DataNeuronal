import React, { useEffect, useMemo, useState } from 'react';
import styled from 'styled-components';
import { AlertTriangle, CalendarClock, RefreshCw } from 'lucide-react';
import {
  countdownTo,
  fetchFinnhubCalendar,
  filterCalendar,
} from '../../utils/calendarFeed';
import { useFinnhubAvailable } from '../../utils/providers';
import { Card, CardHead, CardBody, Chip, Empty, GhostBtn, Note } from '../common/PageShell';
import { Skeleton, StatusBanner } from '../common/LoadState';

const Filters = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 0 0 10px;
`;

const Day = styled.div`
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.6px;
  text-transform: uppercase;
  color: var(--text-muted);
  padding: 10px 12px 4px;
  background: var(--surface-light);
`;

const Row = styled.div`
  display: grid;
  grid-template-columns: 72px 64px minmax(0, 1fr) auto;
  gap: 10px;
  align-items: start;
  padding: 10px 12px;
  border-bottom: 1px solid color-mix(in srgb, var(--border) 60%, transparent);
  font-size: 12px;
  @media (max-width: 640px) {
    grid-template-columns: 56px minmax(0, 1fr);
  }
`;

const Time = styled.span`
  font-family: var(--font-family-mono);
  font-size: 11px;
  color: var(--text-muted);
`;

const Count = styled.span`
  font-family: var(--font-family-mono);
  font-size: 10px;
  font-weight: 700;
  color: ${({ $over }) => ($over ? 'var(--text-muted)' : 'var(--primary)')};
`;

const Affects = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 4px;
`;

const Pill = styled.button`
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text-secondary);
  font-family: var(--font-family-mono);
  font-size: 10px;
  font-weight: 700;
  border-radius: 3px;
  padding: 1px 6px;
  cursor: pointer;
  &:hover { color: var(--primary); border-color: var(--primary); }
`;

const RANGE = [
  { id: 'today', label: 'Hoy' },
  { id: 'week', label: 'Semana' },
];
const KIND = [
  { id: 'all', label: 'Todos' },
  { id: 'macro', label: 'Macro' },
  { id: 'earnings', label: 'Earnings' },
];

export default function CalendarHub({ onPickSymbol, onOpenChart }) {
  const finnhubAvailable = useFinnhubAvailable();
  const [range, setRange] = useState('week');
  const [kind, setKind] = useState('all');
  const [pack, setPack] = useState({ events: [], source: 'sample', error: null });
  const [status, setStatus] = useState('loading');
  const [now, setNow] = useState(Date.now());

  const load = () => {
    setStatus('loading');
    fetchFinnhubCalendar()
      .then((res) => {
        setPack(res);
        setStatus('ready');
      })
      .catch((err) => {
        setPack({ events: [], source: 'sample', error: err?.message || 'Calendar offline' });
        setStatus('error');
      });
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  const rows = useMemo(
    () => filterCalendar(pack.events, { range, kind }, new Date(now)),
    [pack.events, range, kind, now]
  );

  const grouped = useMemo(() => {
    const map = new Map();
    rows.forEach((c) => {
      const list = map.get(c.dateLabel) || [];
      list.push(c);
      map.set(c.dateLabel, list);
    });
    return [...map.entries()];
  }, [rows]);

  const badge = pack.source === 'finnhub' ? 'DELAYED · Finnhub' : 'SAMPLE';
  const badgeTone = pack.source === 'finnhub' ? 'warn' : 'warn';

  const openSym = (sym) => {
    onPickSymbol?.(sym);
    onOpenChart?.(sym);
  };

  return (
    <div>
      <Filters>
        {RANGE.map((r) => (
          <GhostBtn key={r.id} type="button" $active={range === r.id} onClick={() => setRange(r.id)}>
            {r.label}
          </GhostBtn>
        ))}
        {KIND.map((k) => (
          <GhostBtn key={k.id} type="button" $active={kind === k.id} onClick={() => setKind(k.id)}>
            {k.label}
          </GhostBtn>
        ))}
        <GhostBtn type="button" onClick={load} title="Refresh calendar">
          <RefreshCw size={12} /> Refresh
        </GhostBtn>
        <Chip $tone={badgeTone} title={finnhubAvailable ? 'Finnhub economic/earnings' : 'Sin FINNHUB_API_KEY en el backend'}>
          {badge}
        </Chip>
      </Filters>

      {pack.error && <StatusBanner tone="warn" message={pack.error} onRetry={load} />}

      {status === 'loading' && !pack.events.length ? (
        <Card>
          <CardBody>
            <Skeleton $h="18px" $w="40%" />
            <Skeleton $h="48px" style={{ marginTop: 8 }} />
            <Skeleton $h="48px" style={{ marginTop: 8 }} />
          </CardBody>
        </Card>
      ) : !rows.length ? (
        <Empty $minH="180px">
          <strong>Sin eventos en este filtro</strong>
          Cambia a Semana o Todos. El calendario no inventa prints.
        </Empty>
      ) : (
        <Card>
          <CardHead>
            <span className="h">
              <CalendarClock /> Calendario + earnings
            </span>
            <Chip $tone="muted">{rows.length} eventos</Chip>
          </CardHead>
          {grouped.map(([day, items]) => (
            <div key={day}>
              <Day>{day}</Day>
              {items.map((c) => {
                const cd = countdownTo(c.at, now);
                return (
                  <Row key={c.id}>
                    <Time>{c.time}</Time>
                    <Count $over={cd.overdue}>{cd.label}</Count>
                    <div>
                      <div style={{ fontWeight: 700 }}>{c.title}</div>
                      <Affects>
                        {(c.affects || []).map((sym) => (
                          <Pill key={sym} type="button" onClick={() => openSym(sym)}>
                            {sym}
                          </Pill>
                        ))}
                      </Affects>
                    </div>
                    <Chip $tone={c.impact === 'high' ? 'down' : c.impact === 'medium' ? 'warn' : 'muted'}>
                      {c.impact === 'high' ? 'HIGH' : c.impact === 'medium' ? 'MED' : 'LOW'}
                      {c.kind === 'earnings' ? ' · ERN' : ' · MACRO'}
                    </Chip>
                  </Row>
                );
              })}
            </div>
          ))}
          <CardBody>
            <Note>
              <AlertTriangle size={12} />
              Contexto para operar, no consejo financiero.{' '}
              {pack.source === 'sample'
                ? 'Agenda SAMPLE anclada a esta semana — conecta FINNHUB_API_KEY en el backend para datos DELAYED reales.'
                : 'Datos Finnhub DELAYED. No son un print LIVE del desk.'}
            </Note>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
