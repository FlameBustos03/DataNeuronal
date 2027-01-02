import React, { useCallback, useEffect, useState } from 'react';
import styled from 'styled-components';
import { Activity, RefreshCw } from 'lucide-react';
import { Card, CardHead, CardBody, Chip, Empty, Grid, Note, Tile } from '../common/PageShell';
import { Skeleton, StatusBanner } from '../common/LoadState';

const API = process.env.REACT_APP_API_URL || 'http://localhost:5001/api';

const Bars = styled.div`
  display: flex;
  align-items: flex-end;
  gap: 3px;
  height: 64px;
  margin-top: 8px;
`;

const Bar = styled.div`
  flex: 1;
  min-width: 0;
  height: ${({ $h }) => $h}%;
  background: ${({ $neg }) =>
    $neg
      ? 'color-mix(in srgb, var(--sell) 60%, transparent)'
      : 'color-mix(in srgb, var(--buy) 55%, transparent)'};
  border-radius: 2px 2px 0 0;
`;

const Table = styled.div`
  display: grid;
  grid-template-columns: 72px repeat(4, minmax(0, 1fr));
  gap: 6px;
  margin-top: 8px;
  font-size: 11px;
  .h {
    color: var(--text-muted);
    font-size: 9px;
    font-weight: 700;
    letter-spacing: 0.4px;
    text-transform: uppercase;
  }
  .n {
    font-family: var(--font-family-mono);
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

function fmt(value, digits = 2, suffix = '') {
  const n = Number(value);
  if (value == null || value === '' || !Number.isFinite(n)) return '—';
  return `${n.toFixed(digits)}${suffix}`;
}

function fundingBars(series) {
  const values = (series || []).map((row) => Number(row.rate_8h)).filter((n) => Number.isFinite(n));
  if (!values.length) return [];
  const max = Math.max(...values.map((n) => Math.abs(n)), 0.0001);
  return series.map((row) => ({
    date: row.date,
    neg: Number(row.rate_8h) < 0,
    height: Math.max(8, (Math.abs(Number(row.rate_8h)) / max) * 100),
  }));
}

function AssetCard({ asset }) {
  const funding = asset?.funding?.latest;
  const options = asset?.options || {};
  const errors = asset?.errors || {};
  const bars = fundingBars(asset?.funding?.series);

  return (
    <Card>
      <CardHead>
        <span className="h">{asset.currency} · Deribit</span>
        <Chip $tone="warn">CONTEXT</Chip>
      </CardHead>
      <CardBody>
        <Grid $cols="1fr 1fr">
          <Tile
            label="Funding 8h"
            value={fmt(funding?.rate_8h, 4, '%')}
            hint={funding?.date ? String(funding.date).replace('T', ' ').slice(0, 16) : 'Sin funding'}
            tone={funding?.rate_8h > 0.05 ? 'warn' : funding?.rate_8h < -0.05 ? 'warn' : undefined}
          />
          <Tile
            label="DVOL"
            value={fmt(asset?.dvol?.latest?.close, 1)}
            hint={asset?.dvol?.latest?.date || 'Sin índice'}
          />
          <Tile
            label="Vol realizada"
            value={fmt(asset?.realized?.volatility, 1)}
            hint={asset?.realized?.date ? String(asset.realized.date).slice(0, 16) : 'Sin serie'}
          />
          <Tile
            label="IV ATM"
            value={fmt(options.atm_iv, 1)}
            hint={options.expiration ? `Vence ${options.expiration}` : 'Sin cadena'}
          />
          <Tile
            label="Put / call OI"
            value={fmt(options.put_call_oi, 2)}
            hint={
              options.call_oi == null
                ? 'Sin open interest'
                : `Calls ${fmt(options.call_oi, 0)} · Puts ${fmt(options.put_oi, 0)}`
            }
          />
          <Tile
            label="Subyacente"
            value={fmt(options.underlying_price, 0)}
            hint="Precio Deribit, no el tape de Binance"
          />
        </Grid>
        {Object.values(errors).length > 0 && <Note>{Object.values(errors).join(' ')}</Note>}
        <Note style={{ marginTop: 8 }}>{asset.story}</Note>
        {bars.length > 1 && (
          <Bars aria-label={`Funding ${asset.currency}`}>
            {bars.map((bar) => (
              <Bar key={bar.date} $h={bar.height} $neg={bar.neg} title={bar.date} />
            ))}
          </Bars>
        )}
        {options.strikes?.length ? (
          <Table>
            <span className="h">Strike</span>
            <span className="h">Call IV</span>
            <span className="h">Put IV</span>
            <span className="h">Call OI</span>
            <span className="h">Put OI</span>
            {options.strikes.map((row) => (
              <React.Fragment key={row.strike}>
                <span className="n">{fmt(row.strike, 0)}</span>
                <span className="n">{fmt(row.call_iv, 1)}</span>
                <span className="n">{fmt(row.put_iv, 1)}</span>
                <span className="n">{fmt(row.call_oi, 1)}</span>
                <span className="n">{fmt(row.put_oi, 1)}</span>
              </React.Fragment>
            ))}
          </Table>
        ) : (
          <Empty $minH="80px">
            <strong>Sin cadena cercana</strong>
            Deribit no devolvió strikes. No se rellena con una cadena de ejemplo.
          </Empty>
        )}
      </CardBody>
    </Card>
  );
}

export default function DerivativesPanel() {
  const [panel, setPanel] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (refresh = false) => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch(`${API}/derivatives/panel${refresh ? '?refresh=1' : ''}`);
      if (!response.ok) throw new Error(`Backend ${response.status}`);
      setPanel(await response.json());
    } catch (err) {
      setPanel(null);
      setError(err.message || 'No se pudo leer derivados');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(false);
  }, [load]);

  return (
    <>
      <Card>
        <CardHead>
          <span className="h">
            <Activity /> Posicionamiento cripto
          </span>
          <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
            <Chip $tone="warn">CONTEXT</Chip>
            <Chip $tone={panel?.status === 'ok' ? 'primary' : 'muted'}>
              {panel?.status === 'ok' ? 'DERIBIT' : panel?.status === 'openbb_down' ? 'OPENBB OFF' : panel?.status || 'SIN DATO'}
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
              {panel?.cached ? <Note>Caché del backend, hasta 5 minutos.</Note> : null}
            </>
          )}
        </CardBody>
      </Card>

      {panel?.status === 'openbb_down' && (
        <StatusBanner
          tone="warn"
          message="OpenBB no está en el puerto 6900. El panel no inventa funding ni volatilidad."
          onRetry={() => load(true)}
        />
      )}

      <Grid>
        {(panel?.assets || []).map((asset) => (
          <AssetCard key={asset.currency} asset={asset} />
        ))}
      </Grid>
    </>
  );
}
