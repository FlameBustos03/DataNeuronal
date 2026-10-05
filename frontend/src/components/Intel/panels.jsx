import React, { useMemo } from 'react';
import styled from 'styled-components';
import {
  AlertTriangle,
  CalendarClock,
  Flame,
  Gauge,
  Layers,
  Radar,
  ShieldAlert,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  computeSentiment,
  computeFlow,
  computeNarratives,
  computeRiskWatch,
  buildCatalystCalendar,
  buildSignalDigest,
} from '../../utils/intelModels';
import { pinnedSignals } from '../../utils/chatStore';
import { getAsset } from '../../utils/universe';
import { Card, CardHead, CardBody, Grid, Tile, Chip, Empty, Note, fmtPct, fmtPrice } from '../common/PageShell';
import { formatLocalTime } from '../../utils/localTime';

const List = styled.div`
  display: flex;
  flex-direction: column;
`;

const Item = styled.div`
  display: grid;
  grid-template-columns: ${({ $cols }) => $cols || '18px minmax(0, 1fr) auto'};
  gap: 9px;
  align-items: center;
  padding: 9px 12px;
  border-bottom: 1px solid color-mix(in srgb, var(--border) 60%, transparent);
  font-size: 11.5px;

  &:last-child { border-bottom: none; }

  .t { font-weight: 600; }
  .d { font-size: 10.5px; color: var(--text-muted); line-height: 1.45; margin-top: 2px; }
  .n {
    font-family: var(--font-family-mono);
    font-weight: 700;
    text-align: right;
    color: ${({ $tone }) => ($tone === 'up' ? 'var(--buy)' : $tone === 'down' ? 'var(--sell)' : 'var(--text)')};
  }
`;

const SymBtn = styled.button`
  border: none;
  background: none;
  padding: 0;
  color: inherit;
  font: inherit;
  font-family: var(--font-family-mono);
  font-weight: 700;
  cursor: pointer;
  text-align: left;

  &:hover { color: var(--primary); text-decoration: underline; }
`;

const GaugeWrap = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 16px 12px 12px;

  .score {
    font-size: 40px;
    font-weight: 800;
    line-height: 1;
    font-family: var(--font-family-mono);
    letter-spacing: -1.5px;
    color: ${({ $tone }) =>
      $tone === 'up' ? 'var(--buy)' : $tone === 'down' ? 'var(--sell)' : 'var(--warning)'};
  }
  .label {
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.6px;
    text-transform: uppercase;
    color: var(--text-secondary);
  }
`;

const Scale = styled.div`
  position: relative;
  width: 100%;
  height: 10px;
  border-radius: 5px;
  background: linear-gradient(
    to right,
    var(--sell),
    color-mix(in srgb, var(--warning) 70%, transparent),
    var(--buy)
  );

  .pin {
    position: absolute;
    top: -4px;
    bottom: -4px;
    width: 3px;
    border-radius: 2px;
    background: var(--text);
    left: ${({ $pct }) => Math.max(0, Math.min(100, $pct))}%;
    box-shadow: 0 0 0 2px var(--surface);
  }
`;

const CompBar = styled.div`
  display: grid;
  grid-template-columns: 78px minmax(0, 1fr) 38px;
  gap: 8px;
  align-items: center;
  padding: 7px 12px;
  font-size: 11px;

  .track {
    height: 6px;
    border-radius: 3px;
    background: var(--background);
    overflow: hidden;

    div {
      height: 100%;
      width: ${({ $v }) => Math.max(0, Math.min(100, $v))}%;
      background: var(--primary);
    }
  }
  .v { text-align: right; font-family: var(--font-family-mono); font-weight: 700; }
`;

const HeatRow = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 130px) minmax(0, 1fr) 64px;
  gap: 10px;
  align-items: center;
  padding: 9px 12px;
  border-bottom: 1px solid color-mix(in srgb, var(--border) 60%, transparent);

  &:last-child { border-bottom: none; }

  .n { font-size: 11.5px; font-weight: 700; }
  .members { font-size: 10px; color: var(--text-muted); margin-top: 2px; }
  .track {
    position: relative;
    height: 8px;
    border-radius: 4px;
    background: var(--background);

    .fill {
      position: absolute;
      top: 0;
      bottom: 0;
      left: ${({ $avg }) => ($avg >= 0 ? '50%' : `${Math.max(0, 50 + $avg * 6)}%`)};
      width: ${({ $avg }) => `${Math.min(50, Math.abs($avg) * 6)}%`};
      background: ${({ $avg }) => ($avg >= 0 ? 'var(--buy)' : 'var(--sell)')};
      border-radius: 4px;
    }
    .mid {
      position: absolute;
      left: 50%;
      top: -2px;
      bottom: -2px;
      width: 1px;
      background: var(--border);
    }
  }
  .v {
    text-align: right;
    font-size: 11.5px;
    font-weight: 700;
    font-family: var(--font-family-mono);
    color: ${({ $avg }) => ($avg >= 0 ? 'var(--buy)' : 'var(--sell)')};
  }
`;

const DayGroup = styled.div`
  border-bottom: 1px solid var(--border);

  &:last-child { border-bottom: none; }

  .day {
    padding: 7px 12px;
    background: var(--panel-header);
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.6px;
    text-transform: uppercase;
    color: var(--text-muted);
  }
`;

const Affects = styled.div`
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
  margin-top: 4px;
`;

const AffectPill = styled.button`
  height: 19px;
  padding: 0 6px;
  border: 1px solid var(--border);
  border-radius: 3px;
  background: transparent;
  color: var(--text-muted);
  font-size: 9.5px;
  font-weight: 700;
  font-family: var(--font-family-mono);
  cursor: pointer;

  &:hover { color: var(--primary); border-color: var(--primary); }
`;

export function SentimentRadar({ stats, regime }) {
  const s = useMemo(() => computeSentiment(stats), [stats]);

  if (s.score == null) {
    return (
      <Empty>
        <strong>Sin basket suficiente</strong>
        El proxy de sentimiento necesita al menos 3 símbolos con feed live.
      </Empty>
    );
  }

  return (
    <Grid $cols="minmax(0, 0.9fr) minmax(0, 1.1fr)">
      <Card>
        <CardHead>
          <span className="h">
            <Gauge /> Proxy de sentimiento
          </span>
          <Chip $tone={s.tone === 'up' ? 'up' : s.tone === 'down' ? 'down' : 'warn'}>{s.label}</Chip>
        </CardHead>
        <GaugeWrap $tone={s.tone}>
          <div className="score">{s.score}</div>
          <div className="label">{s.label} · {s.n} activos</div>
          <Scale $pct={s.score}>
            <div className="pin" />
          </Scale>
          <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', fontSize: 10, color: 'var(--text-muted)' }}>
            <span>Miedo</span>
            <span>Neutral</span>
            <span>Codicia</span>
          </div>
        </GaugeWrap>
        <CardBody $pad="0 12px 12px">
          <Note>
            <Radar />
            Es un <b>proxy propio</b> calculado con amplitud, impulso y dispersión del basket live —
            no es el índice fear/greed de un tercero.
          </Note>
        </CardBody>
      </Card>

      <Card>
        <CardHead>
          <span className="h">
            <Layers /> De qué está hecho el número
          </span>
        </CardHead>
        {s.components.map((c) => (
          <CompBar key={c.id} $v={c.value} title={c.hint}>
            <span>{c.label}</span>
            <div className="track">
              <div />
            </div>
            <span className="v">{c.value}</span>
          </CompBar>
        ))}
        <CardBody>
          <List>
            {s.components.map((c) => (
              <Item key={`h-${c.id}`} $cols="minmax(0, 1fr)">
                <div>
                  <div className="t">{c.label}</div>
                  <div className="d">{c.hint}</div>
                </div>
              </Item>
            ))}
          </List>
          {regime?.label && (
            <Note style={{ marginTop: 8 }}>
              <Sparkles />
              Régimen del organismo de mercado: <b>{regime.label}</b>. {regime.story}
            </Note>
          )}
        </CardBody>
      </Card>
    </Grid>
  );
}

export function FlowBrief({ stats, onPickSymbol }) {
  const flow = useMemo(() => computeFlow(stats), [stats]);

  if (!flow.n) {
    return (
      <Empty>
        <strong>Sin flujo que reportar</strong>
        El libro de 24h todavía no devolvió datos.
      </Empty>
    );
  }

  const renderRows = (rows, tone) =>
    rows.map((r) => (
      <Item key={`${tone}-${r.symbol}`} $tone={tone}>
        {tone === 'up' ? (
          <TrendingUp size={14} color="var(--buy)" />
        ) : (
          <TrendingDown size={14} color="var(--sell)" />
        )}
        <div>
          <SymBtn type="button" onClick={() => onPickSymbol?.(r.symbol)}>
            {r.symbol}
          </SymBtn>
          <div className="d">
            {getAsset(r.symbol)?.name || r.symbol} · {fmtPrice(r.price)}
          </div>
        </div>
        <span className="n">{fmtPct(r.changePct)}</span>
      </Item>
    ));

  return (
    <>
      <Grid $cols="repeat(auto-fit, minmax(170px, 1fr))">
        <Tile label="Activos live" value={flow.n} hint="Con stream real en el basket" />
        <Tile
          label="En verde"
          value={flow.gainers.filter((g) => g.changePct > 0).length}
          tone="up"
          hint="Del top consultado"
        />
        <Tile
          label="En rojo"
          value={flow.losers.filter((l) => l.changePct < 0).length}
          tone="down"
          hint="Del top consultado"
        />
        <Tile
          label="Volumen medio"
          value={`$${(flow.avgVol / 1e6).toFixed(1)}M`}
          hint="Media 24h del basket"
        />
        <Tile
          label="Spikes de volumen"
          value={flow.spikes.length}
          tone={flow.spikes.length ? 'warn' : 'neutral'}
          hint="Más de 1.8× el volumen medio"
        />
      </Grid>

      <Grid>
        <Card>
          <CardHead>
            <span className="h">
              <TrendingUp /> Líderes 24h
            </span>
          </CardHead>
          <List>{renderRows(flow.gainers, 'up')}</List>
        </Card>

        <Card>
          <CardHead>
            <span className="h">
              <TrendingDown /> Rezagados 24h
            </span>
          </CardHead>
          <List>{renderRows(flow.losers, 'down')}</List>
        </Card>

        <Card>
          <CardHead>
            <span className="h">
              <Flame /> Dónde está el volumen
            </span>
          </CardHead>
          <List>
            {flow.volumeLeaders.map((r) => (
              <Item key={`v-${r.symbol}`} $tone={r.changePct >= 0 ? 'up' : 'down'}>
                <Flame size={14} color={r.volRatio > 1.8 ? 'var(--warning)' : 'var(--text-muted)'} />
                <div>
                  <SymBtn type="button" onClick={() => onPickSymbol?.(r.symbol)}>
                    {r.symbol}
                  </SymBtn>
                  <div className="d">
                    ${(r.volumeQuote / 1e6).toFixed(1)}M · ×{r.volRatio.toFixed(2)} vs media
                  </div>
                </div>
                <span className="n">{fmtPct(r.changePct)}</span>
              </Item>
            ))}
          </List>
        </Card>
      </Grid>
    </>
  );
}

export function NarrativeTracker({ stats, onPickSymbol }) {
  const narratives = useMemo(() => computeNarratives(stats), [stats]);

  if (!narratives.length) {
    return (
      <Empty>
        <strong>Sin narrativas calculables</strong>
        Necesitamos activos live agrupados por tema para medir su calor.
      </Empty>
    );
  }

  return (
    <Grid $cols="minmax(0, 1fr)">
      <Card>
        <CardHead>
          <span className="h">
            <Layers /> Temas por calor 24h
          </span>
          <Chip $tone="primary">{narratives.length} narrativas</Chip>
        </CardHead>
        {narratives.map((n) => (
          <HeatRow key={n.theme} $avg={n.avg}>
            <div>
              <div className="n">{n.label}</div>
              <div className="members">
                {n.members.slice(0, 4).map((m, i) => (
                  <React.Fragment key={m.symbol}>
                    {i > 0 && ' · '}
                    <SymBtn type="button" onClick={() => onPickSymbol?.(m.symbol)}>
                      {m.symbol}
                    </SymBtn>
                  </React.Fragment>
                ))}
              </div>
            </div>
            <div className="track">
              <span className="mid" />
              <span className="fill" />
            </div>
            <div className="v">{fmtPct(n.avg)}</div>
          </HeatRow>
        ))}
        <CardBody>
          <Note>
            <Layers />
            El calor de cada narrativa es la media 24h de sus activos con feed real. Los temas de
            equities aparecen cuando su feed esté conectado — no los rellenamos con ruido.
          </Note>
        </CardBody>
      </Card>
    </Grid>
  );
}

export function RiskWatch({ stats }) {
  const risk = useMemo(() => computeRiskWatch(stats), [stats]);

  return (
    <>
      <Grid $cols="repeat(auto-fit, minmax(180px, 1fr))">
        <Tile
          label="Dispersión"
          value={risk.dispersion == null ? '—' : `${risk.dispersion.toFixed(2)}%`}
          tone={risk.dispersion > 3 ? 'down' : risk.dispersion < 0.6 ? 'warn' : 'up'}
          hint="Desviación típica de los movimientos 24h"
        />
        <Tile
          label="Sesgo del basket"
          value={risk.avg == null ? '—' : fmtPct(risk.avg)}
          tone={risk.avg >= 0 ? 'up' : 'down'}
          hint="Movimiento medio de los activos live"
        />
        <Tile
          label="Alertas activas"
          value={risk.alerts.length}
          tone={risk.alerts.length > 3 ? 'down' : risk.alerts.length ? 'warn' : 'up'}
          hint="Correlaciones rotas y extremos de rango"
        />
      </Grid>

      <Card>
        <CardHead>
          <span className="h">
            <ShieldAlert /> Vigilancia de riesgo
          </span>
        </CardHead>
        {risk.alerts.length ? (
          <List>
            {risk.alerts.map((a) => (
              <Item key={a.id} $tone={a.tone}>
                <AlertTriangle
                  size={14}
                  color={a.tone === 'down' ? 'var(--sell)' : a.tone === 'up' ? 'var(--buy)' : 'var(--warning)'}
                />
                <div>
                  <div className="t">{a.title}</div>
                  <div className="d">
                    {a.detail} <b style={{ color: 'var(--text-secondary)' }}>{a.action}</b>
                  </div>
                </div>
                <Chip $tone={a.tone}>{a.tone === 'up' ? 'ALZA' : a.tone === 'down' ? 'BAJA' : 'OJO'}</Chip>
              </Item>
            ))}
          </List>
        ) : (
          <Empty $minH="140px">
            <strong>Sin alertas de riesgo</strong>
            El basket se mueve junto y nadie está en un extremo de su rango. Buena señal, no
            invitación a subir size.
          </Empty>
        )}
      </Card>
    </>
  );
}

export function CatalystCalendar({ onPickSymbol }) {
  const calendar = useMemo(() => buildCatalystCalendar(), []);
  const grouped = useMemo(() => {
    const map = new Map();
    calendar.forEach((c) => {
      const list = map.get(c.dateLabel) || [];
      list.push(c);
      map.set(c.dateLabel, list);
    });
    return [...map.entries()];
  }, [calendar]);

  return (
    <Grid $cols="minmax(0, 1fr)">
      <Card>
        <CardHead>
          <span className="h">
            <CalendarClock /> Calendario de catalizadores
          </span>
          <Chip $tone="warn" title="No hay API de earnings/macro conectada en este build">
            SAMPLE
          </Chip>
        </CardHead>
        {grouped.map(([day, items]) => (
          <DayGroup key={day}>
            <div className="day">{day}</div>
            {items.map((c) => (
              <Item key={c.id} $cols="52px minmax(0, 1fr) auto">
                <span style={{ fontFamily: 'var(--font-family-mono)', fontSize: 11, color: 'var(--text-muted)' }}>
                  {c.time}
                </span>
                <div>
                  <div className="t">{c.title}</div>
                  <Affects>
                    {c.affects.map((sym) => (
                      <AffectPill key={sym} type="button" onClick={() => onPickSymbol?.(sym)}>
                        {sym}
                      </AffectPill>
                    ))}
                  </Affects>
                </div>
                <Chip $tone={c.impact === 'high' ? 'down' : c.impact === 'medium' ? 'warn' : 'muted'}>
                  {c.impact === 'high' ? 'ALTO' : c.impact === 'medium' ? 'MEDIO' : 'BAJO'}
                </Chip>
              </Item>
            ))}
          </DayGroup>
        ))}
        <CardBody>
          <Note>
            <AlertTriangle />
            Agenda de <b>muestra</b> anclada a la semana actual para probar el flujo de trabajo. No
            son prints confirmados: cuando se conecte un proveedor de calendario, esta vista se llena
            con fechas reales sin cambiar la UI.
          </Note>
        </CardBody>
      </Card>
    </Grid>
  );
}

export function SignalDigest({ stats, regime, onPickSymbol, onOpenChats }) {
  const items = useMemo(() => {
    const flow = computeFlow(stats);
    const sentiment = computeSentiment(stats);
    return buildSignalDigest({ pins: pinnedSignals(8), flow, sentiment, regime });
  }, [stats, regime]);

  return (
    <Grid $cols="minmax(0, 1fr)">
      <Card>
        <CardHead>
          <span className="h">
            <Sparkles /> Resumen del día
          </span>
          {onOpenChats && (
            <Chip $tone="primary" as="button" onClick={onOpenChats} style={{ cursor: 'pointer' }}>
              Ver pins en Chats
            </Chip>
          )}
        </CardHead>
        {items.length ? (
          <List>
            {items.map((it) => (
              <Item key={it.id} $tone={it.action === 'COMPRA' ? 'up' : it.action === 'VENTA' ? 'down' : 'neutral'}>
                {it.kind === 'pin' ? (
                  <Sparkles size={14} color="var(--primary)" />
                ) : it.kind === 'flow' ? (
                  <Flame size={14} color="var(--warning)" />
                ) : (
                  <Radar size={14} color="var(--text-muted)" />
                )}
                <div>
                  <div className="t">
                    {it.symbol ? (
                      <SymBtn type="button" onClick={() => onPickSymbol?.(it.symbol)}>
                        {it.title}
                      </SymBtn>
                    ) : (
                      it.title
                    )}
                  </div>
                  <div className="d">{it.detail}</div>
                </div>
                <span className="n" style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                  {formatLocalTime(it.at)}
                </span>
              </Item>
            ))}
          </List>
        ) : (
          <Empty $minH="160px">
            <strong>Nada que resumir todavía</strong>
            Comparte una señal desde el Neural Tree o Quant y aparecerá aquí.
          </Empty>
        )}
      </Card>
    </Grid>
  );
}
