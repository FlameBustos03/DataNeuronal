import React, { useCallback, useEffect, useState } from 'react';
import styled from 'styled-components';
import { RefreshCw, CandlestickChart } from 'lucide-react';
import { Card, CardHead, CardBody, Chip, Empty, Note, Tile } from '../common/PageShell';
import { Skeleton, StatusBanner } from '../common/LoadState';
import { formatPrice } from '../../utils/contextPanel';

const API = process.env.REACT_APP_API_URL || 'http://localhost:5001/api';

const Table = styled.div`
  display: grid;
  grid-template-columns: 64px repeat(6, minmax(0, 1fr));
  gap: 6px;
  margin-top: 8px;
  font-size: 11px;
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

export default function EquityOptionsPanel() {
  const [symbol, setSymbol] = useState('SPY');
  const [panel, setPanel] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (refresh = false, next = symbol) => {
    setLoading(true);
    setError('');
    try {
      const url = `${API}/equity-options/panel?symbol=${encodeURIComponent(next)}${refresh ? '&refresh=1' : ''}`;
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Backend ${response.status}`);
      setPanel(await response.json());
    } catch (err) {
      setPanel(null);
      setError(err.message || 'No se pudo leer la cadena');
    } finally {
      setLoading(false);
    }
  }, [symbol]);

  useEffect(() => {
    load(false, symbol);
  }, [load, symbol]);

  const chain = panel?.chain || {};

  return (
    <>
      <Card>
        <CardHead>
          <span className="h"><CandlestickChart /> Opciones equity</span>
          <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
            <Chip $tone="warn">DELAYED</Chip>
            <Chip $tone="muted">PAPER</Chip>
            {['SPY', 'QQQ', 'AAPL'].map((ticker) => (
              <button key={ticker} type="button" onClick={() => setSymbol(ticker)} style={{ border: '1px solid var(--border)', background: 'transparent', color: 'var(--text)', borderRadius: 4, padding: '2px 8px', cursor: 'pointer' }}>
                {ticker}
              </button>
            ))}
            <Refresh type="button" onClick={() => load(true)}><RefreshCw size={12} /> Actualizar</Refresh>
          </span>
        </CardHead>
        <CardBody>
          {loading && !panel ? <Skeleton height={64} /> : error ? (
            <StatusBanner tone="error" message={error} onRetry={() => load(true)} />
          ) : (
            <>
              <Note>{panel?.note}</Note>
              <Tile label="Spot delayed" value={formatPrice(chain.spot)} />
              <Tile label="Expiry" value={chain.expiry || '—'} />
              <Tile label="ATM" value={formatPrice(chain.atm_strike)} />
              <Tile label="Put/Call OI" value={chain.put_call_oi ?? '—'} />
              <Tile label="IV" value={chain.iv_available ? chain.atm_iv : 'no publicada'} hint="Nasdaq mandó IV en 0; no se inventa." />
            </>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHead>
          <span className="h">Strikes cerca del ATM · {symbol}</span>
        </CardHead>
        <CardBody>
          {(chain.strikes || []).length ? (
            <Table>
              <div className="h">Strike</div>
              <div className="h">Call bid</div>
              <div className="h">Call ask</div>
              <div className="h">Call OI</div>
              <div className="h">Put bid</div>
              <div className="h">Put ask</div>
              <div className="h">Put OI</div>
              {chain.strikes.map((row) => (
                <React.Fragment key={row.strike}>
                  <div className="n">{formatPrice(row.strike)}</div>
                  <div className="n">{formatPrice(row.call_bid)}</div>
                  <div className="n">{formatPrice(row.call_ask)}</div>
                  <div className="n">{row.call_oi ?? '—'}</div>
                  <div className="n">{formatPrice(row.put_bid)}</div>
                  <div className="n">{formatPrice(row.put_ask)}</div>
                  <div className="n">{row.put_oi ?? '—'}</div>
                </React.Fragment>
              ))}
            </Table>
          ) : <Empty>Sin cadena delayed.</Empty>}
        </CardBody>
      </Card>
    </>
  );
}
