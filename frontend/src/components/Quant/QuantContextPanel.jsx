import React, { useCallback, useEffect, useState } from 'react';
import { Card, CardHead, CardBody, Chip, Empty, Grid, Note, Tile } from '../common/PageShell';
import { Skeleton, StatusBanner } from '../common/LoadState';
import { formatPrice } from '../../utils/contextPanel';

const API = process.env.REACT_APP_API_URL || 'http://localhost:5001/api';

export default function QuantContextPanel({ symbol = 'SPY' }) {
  const [panel, setPanel] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (refresh = false) => {
    setLoading(true);
    setError('');
    try {
      const url = `${API}/quant/context?symbol=${encodeURIComponent(symbol)}${refresh ? '&refresh=1' : ''}`;
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Backend ${response.status}`);
      setPanel(await response.json());
    } catch (err) {
      setPanel(null);
      setError(err.message || 'No se pudieron leer las métricas');
    } finally {
      setLoading(false);
    }
  }, [symbol]);

  useEffect(() => {
    load(false);
  }, [load]);

  const metrics = panel?.metrics || {};
  const factors = metrics.factors || {};
  const coint = metrics.cointegration || {};
  const garch = metrics.garch || {};

  return (
    <div style={{ padding: '0 16px 16px' }}>
      <Card>
        <CardHead>
          <span className="h">Riesgo descriptivo · {symbol}</span>
          <span style={{ display: 'inline-flex', gap: 6 }}>
            <Chip $tone="warn">CONTEXT</Chip>
            <Chip $tone="muted">no predictor</Chip>
          </span>
        </CardHead>
        <CardBody>
          {loading && !panel ? <Skeleton height={72} /> : error ? (
            <StatusBanner tone="error" message={error} onRetry={() => load(true)} />
          ) : (
            <>
              <Note>{panel?.note}</Note>
              <Grid>
                <Tile label="Sortino" value={metrics.sortino ?? '—'} />
                <Tile label={`Beta vs ${metrics.benchmark || '—'}`} value={metrics.beta ?? '—'} />
                <Tile label="Mom. 21d" value={factors.momentum_21d != null ? `${factors.momentum_21d}%` : '—'} />
                <Tile label="Vol 21d" value={factors.realized_vol_21d != null ? `${factors.realized_vol_21d}%` : '—'} />
                <Tile label="GARCH vol" value={garch.last_vol_annual != null ? `${garch.last_vol_annual}%` : '—'} hint={garch.note} />
                <Tile label={`Coint. vs ${metrics.pair || '—'}`} value={coint.df_t ?? '—'} hint={coint.read} />
              </Grid>
              {coint.read ? <Note>{coint.read}</Note> : null}
            </>
          )}
        </CardBody>
      </Card>

      <Card style={{ marginTop: 10 }}>
        <CardHead>
          <span className="h">FX BCE</span>
          <Chip $tone="warn">CONTEXT</Chip>
        </CardHead>
        <CardBody>
          <Note>{panel?.fx_note}</Note>
          {(panel?.fx || []).length ? (
            <Grid>
              {panel.fx.map((row) => (
                <Tile key={row.symbol} label={`${row.symbol} · ${row.date}`} value={formatPrice(row.close)} />
              ))}
            </Grid>
          ) : <Empty>Sin fixings del BCE.</Empty>}
        </CardBody>
      </Card>
    </div>
  );
}
