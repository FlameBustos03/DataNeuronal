import React, { useCallback, useEffect, useState } from 'react';
import styled from 'styled-components';
import { RefreshCw, ShieldAlert } from 'lucide-react';
import { Card, CardHead, CardBody, Chip, Empty, Grid, Note, Tile } from '../common/PageShell';
import { Skeleton, StatusBanner } from '../common/LoadState';
import { formatCompact } from '../../utils/contextPanel';

const API = process.env.REACT_APP_API_URL || 'http://localhost:5001/api';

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

export default function PositioningPanel() {
  const [panel, setPanel] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (refresh = false) => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch(`${API}/cot/panel${refresh ? '?refresh=1' : ''}`);
      if (!response.ok) throw new Error(`Backend ${response.status}`);
      setPanel(await response.json());
    } catch (err) {
      setPanel(null);
      setError(err.message || 'No se pudo leer el COT');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(false);
  }, [load]);

  const eia = panel?.eia || {};

  return (
    <>
      <Card>
        <CardHead>
          <span className="h"><ShieldAlert /> COT y petróleo</span>
          <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
            <Chip $tone="warn">CONTEXT</Chip>
            <Chip $tone="warn">DELAYED</Chip>
            <Refresh type="button" onClick={() => load(true)}><RefreshCw size={12} /> Actualizar</Refresh>
          </span>
        </CardHead>
        <CardBody>
          {loading && !panel ? <Skeleton height={64} /> : error ? (
            <StatusBanner tone="error" message={error} onRetry={() => load(true)} />
          ) : <Note>{panel?.note}</Note>}
        </CardBody>
      </Card>

      <Grid>
        {(panel?.markets || []).map((market) => (
          <Card key={market.id}>
            <CardHead>
              <span className="h">{market.label}</span>
              <Chip $tone="muted">{market.latest?.date || 'sin fecha'}</Chip>
            </CardHead>
            <CardBody>
              {market.latest ? (
                <>
                  <Tile label="Neto no comercial" value={formatCompact(market.latest.noncommercial_net)} />
                  <Tile label="Open interest" value={formatCompact(market.latest.open_interest)} />
                  <Note>{market.read}</Note>
                </>
              ) : <Empty>{market.read}</Empty>}
            </CardBody>
          </Card>
        ))}
      </Grid>

      <Card>
        <CardHead>
          <span className="h">EIA petróleo</span>
          <Chip $tone={eia.status === 'missing_key' ? 'warn' : 'muted'}>{eia.status || '—'}</Chip>
        </CardHead>
        <CardBody>
          <Note>{eia.note || 'EIA todavía no respondió.'}</Note>
          {(eia.spot || []).length ? eia.spot.map((row) => (
            <Note key={`${row.symbol}-${row.date}`}>{row.date} · {row.symbol}: {row.price}</Note>
          )) : null}
        </CardBody>
      </Card>
    </>
  );
}
