import React, { useCallback, useEffect, useState } from 'react';
import styled from 'styled-components';
import { Landmark, RefreshCw } from 'lucide-react';
import { Card, CardHead, CardBody, Chip, Empty, Grid, Note, Tile } from '../common/PageShell';
import { Skeleton, StatusBanner } from '../common/LoadState';
import { curvePath, formatRate, formatSpread, macroStatusLabel } from '../../utils/macroPanel';

const API = process.env.REACT_APP_API_URL || 'http://localhost:5001/api';

const Chart = styled.svg`
  width: 100%;
  height: 132px;
  display: block;
`;

const Maturities = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(52px, 1fr));
  gap: 6px;
  margin-top: 8px;
`;

const Maturity = styled.div`
  border: 1px solid var(--border);
  border-radius: 4px;
  padding: 6px 4px;
  text-align: center;
  .m {
    font-size: 9px;
    font-weight: 700;
    color: var(--text-muted);
  }
  .r {
    margin-top: 2px;
    font-family: var(--font-family-mono);
    font-size: 11px;
    font-weight: 700;
  }
`;

const Bars = styled.div`
  display: flex;
  align-items: flex-end;
  gap: 4px;
  height: 88px;
  margin-top: 8px;
`;

const Bar = styled.div`
  flex: 1;
  min-width: 0;
  height: ${({ $h }) => $h}%;
  background: color-mix(in srgb, var(--primary) 55%, transparent);
  border-radius: 2px 2px 0 0;
`;

const Event = styled.div`
  display: grid;
  grid-template-columns: 92px minmax(0, 1fr);
  gap: 10px;
  padding: 8px 0;
  border-bottom: 1px solid color-mix(in srgb, var(--border) 60%, transparent);
  font-size: 12px;
  .d {
    font-family: var(--font-family-mono);
    font-size: 11px;
    color: var(--text-muted);
  }
`;

const Refresh = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 26px;
  padding: 0 10px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: transparent;
  color: var(--text-secondary);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
`;

function cpiBars(series) {
  const values = (series || []).map((row) => Number(row.value)).filter((n) => Number.isFinite(n));
  if (!values.length) return [];
  const max = Math.max(...values.map((n) => Math.abs(n)), 0.1);
  return (series || []).map((row) => ({
    date: row.date,
    height: Math.max(8, (Math.abs(Number(row.value)) / max) * 100),
  }));
}

export default function MacroPanel() {
  const [panel, setPanel] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (refresh = false) => {
    setLoading(true);
    setError('');
    try {
      const url = `${API}/macro/panel${refresh ? '?refresh=1' : ''}`;
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Backend ${response.status}`);
      const body = await response.json();
      setPanel(body);
    } catch (err) {
      setPanel(null);
      setError(err.message || 'No se pudo leer el panel macro');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(false);
  }, [load]);

  const curve = panel?.yield_curve;
  const points = curve?.points || [];
  const path = curvePath(points);
  const cpi = panel?.cpi;
  const bars = cpiBars(cpi?.series);
  const errors = panel?.errors || {};

  return (
    <>
      <Card>
        <CardHead>
          <span className="h">
            <Landmark /> Régimen macro
          </span>
          <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
            <Chip $tone="warn">CONTEXT</Chip>
            <Chip $tone="warn">DELAYED</Chip>
            <Chip $tone={panel?.status === 'ok' ? 'primary' : 'muted'}>
              {macroStatusLabel(panel?.status)}
            </Chip>
            <Refresh type="button" onClick={() => load(true)}>
              <RefreshCw size={12} /> Actualizar
            </Refresh>
          </span>
        </CardHead>
        <CardBody>
          {loading && !panel ? (
            <Skeleton height={72} />
          ) : error ? (
            <StatusBanner tone="error" message={error} onRetry={() => load(true)} />
          ) : (
            <>
              <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5 }}>{panel?.regime}</p>
              <Note style={{ marginTop: 8 }}>{panel?.note}</Note>
              {panel?.cached ? <Note>Caché del backend, hasta 15 minutos.</Note> : null}
            </>
          )}
        </CardBody>
      </Card>

      {panel?.status === 'openbb_down' && (
        <StatusBanner
          tone="warn"
          message="OpenBB no está en el puerto 6900. El panel no inventa tasas mientras el servicio está apagado."
          onRetry={() => load(true)}
        />
      )}

      <Grid>
        <Card>
          <CardHead>
            <span className="h">Curva de tasas EE.UU.</span>
            <Chip $tone="muted">{curve?.as_of || 'sin fecha'}</Chip>
          </CardHead>
          <CardBody>
            {errors.yield_curve && <Note>{errors.yield_curve}</Note>}
            {points.length < 2 ? (
              <Empty $minH="120px">
                <strong>Sin curva publicada</strong>
                FRED no devolvió vencimientos. No se rellena con una curva de ejemplo.
              </Empty>
            ) : (
              <>
                <Chart viewBox="0 0 320 120" role="img" aria-label="Curva de tasas nominal">
                  <path d={path} fill="none" stroke="var(--primary)" strokeWidth="2" />
                </Chart>
                <Maturities>
                  {points.map((point) => (
                    <Maturity key={point.maturity}>
                      <div className="m">{point.maturity}</div>
                      <div className="r">{formatRate(point.rate)}</div>
                    </Maturity>
                  ))}
                </Maturities>
              </>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHead>
            <span className="h">Inflación y Fed</span>
            <Chip $tone="muted">CPI 12m</Chip>
          </CardHead>
          <CardBody>
            <Grid $cols="1fr 1fr">
              <Tile
                label="CPI interanual"
                value={formatRate(cpi?.latest?.value)}
                hint={
                  cpi?.latest?.date
                    ? `${cpi.latest.source === 'bls' ? 'BLS' : 'Fed Cleveland'} · ${cpi.latest.date}`
                    : 'Sin print'
                }
              />
              <Tile
                label="Fondos federales"
                value={formatRate(panel?.effr?.rate)}
                hint={
                  panel?.effr?.target_low != null
                    ? `Rango ${formatRate(panel.effr.target_low)}–${formatRate(panel.effr.target_high)}`
                    : panel?.effr?.date || 'Sin dato'
                }
              />
              <Tile
                label="10 años − 2 años"
                value={formatSpread(curve?.spread_10y_2y)}
                hint={curve?.shape ? `Curva ${curve.shape}` : 'Sin spread'}
                tone={curve?.shape === 'invertida' ? 'warn' : undefined}
              />
              <Tile
                label="Cambio CPI"
                value={cpi?.change == null ? '—' : `${cpi.change > 0 ? '+' : ''}${cpi.change.toFixed(2)} pp`}
                hint="Contra el print anterior"
              />
            </Grid>
            {(errors.cpi || errors.effr) && <Note>{errors.cpi || errors.effr}</Note>}
            {bars.length > 1 && (
              <Bars aria-label="CPI interanual reciente">
                {bars.map((bar) => (
                  <Bar key={bar.date} $h={bar.height} title={`${bar.date}`} />
                ))}
              </Bars>
            )}
          </CardBody>
        </Card>
      </Grid>

      <Card>
        <CardHead>
          <span className="h">Publicaciones de la Fed</span>
          <Chip $tone="warn">DELAYED</Chip>
        </CardHead>
        <CardBody>
          {errors.fed_calendar && <Note>{errors.fed_calendar}</Note>}
          <Note>Publicaciones estadísticas de la Reserva Federal. No es el calendario de reuniones del FOMC.</Note>
          {!panel?.calendar?.length ? (
            <Empty $minH="100px">
              <strong>Sin publicaciones de la Fed en la ventana</strong>
              Si la Reserva Federal no publica el calendario, esta lista queda vacía.
            </Empty>
          ) : (
            panel.calendar.map((event) => (
              <Event key={`${event.date}-${event.event}`}>
                <span className="d">{String(event.date).slice(0, 10)}</span>
                <span>
                  {event.event}
                  {event.source ? ` · ${event.source}` : ''}
                </span>
              </Event>
            ))
          )}
        </CardBody>
      </Card>
    </>
  );
}
