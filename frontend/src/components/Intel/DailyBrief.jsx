import React, { useMemo } from 'react';
import styled from 'styled-components';
import { Sparkles, AlertTriangle } from 'lucide-react';
import { buildDailyBrief } from '../../utils/dailyBrief';
import { listConfluence } from '../../utils/confluenceBus';
import { Card, CardHead, CardBody, Chip, Empty, Note } from '../common/PageShell';

const Item = styled.button`
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 8px;
  width: 100%;
  padding: 8px 12px;
  border: none;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
  border-bottom: 1px solid color-mix(in srgb, var(--border) 55%, transparent);
  &:hover { background: var(--surface-light); }
  .t { font-weight: 700; font-size: 12px; }
  .d { font-size: 10.5px; color: var(--text-muted); margin-top: 2px; }
`;

export default function DailyBrief({ stats, regime, calendar = [], onPickSymbol }) {
  const brief = useMemo(() => {
    void listConfluence().length;
    return buildDailyBrief({ stats, regime, calendar });
  }, [stats, regime, calendar]);

  const empty = !brief.movers.length && !brief.catalysts.length && !brief.signals.length;

  return (
    <Card>
      <CardHead>
        <span className="h">
          <Sparkles /> AI Daily Brief
        </span>
        <Chip $tone="warn">INTERNO</Chip>
      </CardHead>
      {empty ? (
        <Empty $minH="140px">
          <strong>Brief aún vacío</strong>
          Necesita el book 24h y/o un veredicto de confluencia. No rellenamos con noticias inventadas.
        </Empty>
      ) : (
        <>
          <CardBody>
            <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: 0.5, color: 'var(--text-muted)' }}>
              3 movers
            </div>
          </CardBody>
          {brief.movers.map((m) => (
            <Item key={m.symbol} type="button" onClick={() => onPickSymbol?.(m.symbol)}>
              <div>
                <div className="t">{m.title}</div>
                <div className="d">Tape 24h · click → Chart</div>
              </div>
              <Chip $tone={m.changePct >= 0 ? 'up' : 'down'}>{m.changePct >= 0 ? '+' : ''}{m.changePct.toFixed(2)}</Chip>
            </Item>
          ))}
          <CardBody>
            <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: 0.5, color: 'var(--text-muted)' }}>
              2 catalizadores
            </div>
          </CardBody>
          {brief.catalysts.length ? (
            brief.catalysts.map((c) => (
              <Item
                key={c.id}
                type="button"
                onClick={() => onPickSymbol?.(c.affects[0])}
              >
                <div>
                  <div className="t">{c.title}</div>
                  <div className="d">
                    {c.kind} · {c.source} · {(c.affects || []).join(' ')}
                  </div>
                </div>
                <Chip $tone={c.impact === 'high' ? 'down' : 'warn'}>{c.impact}</Chip>
              </Item>
            ))
          ) : (
            <CardBody>
              <Note>Sin catalizador de calendario para hoy — no inventamos uno.</Note>
            </CardBody>
          )}
          <CardBody>
            <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: 0.5, color: 'var(--text-muted)' }}>
              1 régimen
            </div>
            <div style={{ fontWeight: 800, marginTop: 4 }}>{brief.regime.label}</div>
            <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{brief.regime.story}</div>
          </CardBody>
          <CardBody>
            <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: 0.5, color: 'var(--text-muted)' }}>
              Top Tree / Quant
            </div>
          </CardBody>
          {brief.signals.length ? (
            brief.signals.map((s) => (
              <Item key={s.symbol} type="button" onClick={() => onPickSymbol?.(s.symbol)}>
                <div>
                  <div className="t">
                    {s.symbol} · {s.action}
                  </div>
                  <div className="d">{s.reason}</div>
                </div>
                <Chip $tone={s.action === 'COMPRA' ? 'up' : 'down'}>{s.score100}</Chip>
              </Item>
            ))
          ) : (
            <CardBody>
              <Note>Aún no hay COMPRA/VENTA publicados en el bus de confluencia.</Note>
            </CardBody>
          )}
          <CardBody>
            <Note>
              <AlertTriangle size={12} /> {brief.disclaimer}
            </Note>
          </CardBody>
        </>
      )}
    </Card>
  );
}
