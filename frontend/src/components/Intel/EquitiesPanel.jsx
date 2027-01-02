import React, { useCallback, useEffect, useState } from 'react';
import styled from 'styled-components';
import { Landmark, RefreshCw } from 'lucide-react';
import { Card, CardHead, CardBody, Chip, Empty, Grid, Note, Tile } from '../common/PageShell';
import { Skeleton, StatusBanner } from '../common/LoadState';
import { formatCompact, formatPct, formatPrice, formatWeight } from '../../utils/contextPanel';

const API = process.env.REACT_APP_API_URL || 'http://localhost:5001/api';

const Table = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1.4fr) 72px 72px;
  gap: 6px;
  margin-top: 8px;
  font-size: 12px;
  .h { color: var(--text-muted); font-size: 9px; font-weight: 700; text-transform: uppercase; }
  .n { font-family: var(--font-family-mono); }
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

export default function EquitiesPanel() {
  const [symbol, setSymbol] = useState('SPY');
  const [panel, setPanel] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (refresh = false, next = symbol) => {
    setLoading(true);
    setError('');
    try {
      const url = `${API}/equities/panel?symbol=${encodeURIComponent(next)}${refresh ? '&refresh=1' : ''}`;
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Backend ${response.status}`);
      setPanel(await response.json());
    } catch (err) {
      setPanel(null);
      setError(err.message || 'No se pudo leer equities');
    } finally {
      setLoading(false);
    }
  }, [symbol]);

  useEffect(() => {
    load(false, symbol);
  }, [load, symbol]);

  const quote = (panel?.quotes || []).find((row) => row.symbol === symbol) || panel?.quotes?.[0];

  return (
    <>
      <Card>
        <CardHead>
          <span className="h"><Landmark /> Equities y ETFs</span>
          <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
            <Chip $tone="warn">DELAYED</Chip>
            <Refresh type="button" onClick={() => load(true)}><RefreshCw size={12} /> Actualizar</Refresh>
          </span>
        </CardHead>
        <CardBody>
          {loading && !panel ? <Skeleton height={64} /> : error ? (
            <StatusBanner tone="error" message={error} onRetry={() => load(true)} />
          ) : (
            <>
              <Note>{panel?.note}</Note>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                {(panel?.quotes || []).map((row) => (
                  <button
                    key={row.symbol}
                    type="button"
                    onClick={() => setSymbol(row.symbol)}
                    style={{
                      border: '1px solid var(--border)',
                      background: row.symbol === symbol ? 'color-mix(in srgb, var(--primary) 16%, transparent)' : 'transparent',
                      color: 'var(--text)',
                      borderRadius: 4,
                      padding: '4px 8px',
                      cursor: 'pointer',
                    }}
                  >
                    {row.symbol} {formatPrice(row.price)}
                  </button>
                ))}
              </div>
            </>
          )}
        </CardBody>
      </Card>

      <Grid>
        <Card>
          <CardHead>
            <span className="h">{symbol} delayed</span>
            <Chip $tone="warn">Nasdaq</Chip>
          </CardHead>
          <CardBody>
            {quote ? (
              <>
                <Tile label="Último" value={formatPrice(quote.price)} hint="DELAYED" />
                <Tile label="Cambio" value={formatPct(quote.change_pct)} />
                <Tile label="Volumen" value={formatCompact(quote.volume)} />
              </>
            ) : <Empty>Sin quote delayed.</Empty>}
          </CardBody>
        </Card>

        <Card>
          <CardHead>
            <span className="h">Holdings {symbol}</span>
            <Chip $tone="muted">{panel?.holdings_source || 'sin fuente'}</Chip>
          </CardHead>
          <CardBody>
            {(panel?.holdings || []).length ? (
              <Table>
                <div className="h">Nombre</div><div className="h">Peso</div><div className="h">Ticker</div>
                {panel.holdings.map((row) => (
                  <React.Fragment key={`${row.symbol || row.name}-${row.weight}`}>
                    <div>{row.name}</div>
                    <div className="n">{formatWeight(row.weight)}</div>
                    <div className="n">{row.symbol || '—'}</div>
                  </React.Fragment>
                ))}
              </Table>
            ) : <Empty>Este símbolo no publicó holdings de ETF.</Empty>}
          </CardBody>
        </Card>

        <Card>
          <CardHead>
            <span className="h">Estados SEC {symbol}</span>
            <Chip $tone="muted">CONTEXT</Chip>
          </CardHead>
          <CardBody>
            {(panel?.financials || []).length ? panel.financials.map((row) => (
              <Note key={row.period_ending}>
                FY {row.fiscal_year || row.period_ending}: revenue {formatCompact(row.revenue)} · neto {formatCompact(row.net_income)}
              </Note>
            )) : <Empty>Sin income statement SEC para este ticker.</Empty>}
          </CardBody>
        </Card>
      </Grid>
    </>
  );
}
