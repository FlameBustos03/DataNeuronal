import React, { useEffect, useState } from 'react';
import styled from 'styled-components';
import { Download, Trash2 } from 'lucide-react';
import { AlertManager, Validation } from '../utils/alerts';
import { calcPositionSize } from '../utils/riskCalc';
import { exportOrders } from '../utils/export';
import {
  placeOrder,
  cancelOrder,
  snapshot,
  subscribePaper,
  resetPaper,
  setQuote,
  flatten,
} from '../utils/paperEngine';
import { recordRiskTrade, loadRiskDesk, riskBudget } from '../utils/riskDesk';
import { useDeskAuth } from '../context/DeskAuth';
import { isLiveSymbol } from '../hooks/useLiveMarket';
import { formatDeskPrice, formatTicketPrice } from '../utils/formatPrice';

/**
 * Dense paper trading ticket — same book as FLOW (`qnv_paper_v1`).
 */

const Panel = styled.div`
  display: flex;
  flex-direction: column;
  background: var(--surface);
  border: none;
  height: 100%;
  min-height: 0;
`;

const Head = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 32px;
  padding: 0 10px;
  background: var(--panel-header);
  border-bottom: 1px solid var(--border);
`;

const Title = styled.span`
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.4px;
  color: var(--text-secondary);
`;

const SimBanner = styled.div`
  padding: 6px 10px;
  font-size: 10px;
  font-weight: 600;
  color: var(--warning);
  background: color-mix(in srgb, var(--warning) 10%, var(--surface));
  border-bottom: 1px solid color-mix(in srgb, var(--warning) 35%, var(--border));
`;

const Badge = styled.span`
  font-size: 9px;
  font-weight: 700;
  text-transform: uppercase;
  padding: 2px 6px;
  border-radius: 2px;
  color: var(--warning);
  border: 1px solid currentColor;
`;

const Stats = styled.div`
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  border-bottom: 1px solid var(--border);
`;

const Stat = styled.div`
  padding: 8px 10px;
  border-right: 1px solid var(--border);
  &:last-child { border-right: none; }
  .k {
    font-size: 9px;
    color: var(--text-muted);
    text-transform: uppercase;
    letter-spacing: 0.3px;
  }
  .v {
    margin-top: 2px;
    font-size: 13px;
    font-weight: 700;
    font-family: var(--font-family-mono);
    color: ${({ $tone }) =>
      $tone === 'up' ? 'var(--buy)' : $tone === 'down' ? 'var(--sell)' : 'var(--text)'};
  }
`;

const Body = styled.div`
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex: 1;
  min-height: 0;
  overflow: auto;
`;

const Row = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
`;

const Field = styled.label`
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 9px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.3px;
  color: var(--text-muted);

  input, select {
    height: 28px;
    padding: 0 8px;
    background: var(--background);
    border: 1px solid var(--border);
    border-radius: 3px;
    color: var(--text);
    font-size: 12px;
    font-family: var(--font-family-mono);
    &:focus { outline: none; border-color: var(--primary); }
  }
`;

const SymLine = styled.div`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  font-size: 12px;
  .sym {
    font-weight: 700;
    font-family: var(--font-family-mono);
  }
  .px {
    font-family: var(--font-family-mono);
    color: var(--text-secondary);
  }
`;

const Actions = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
`;

const SideBtn = styled.button`
  height: 34px;
  border: 1px solid
    ${({ $side, $active }) =>
      $active
        ? $side === 'buy'
          ? 'var(--buy)'
          : 'var(--sell)'
        : 'var(--border)'};
  border-radius: 3px;
  background: ${({ $side, $active }) =>
    $active
      ? $side === 'buy'
        ? 'color-mix(in srgb, var(--buy) 22%, transparent)'
        : 'color-mix(in srgb, var(--sell) 22%, transparent)'
      : 'transparent'};
  color: ${({ $side }) => ($side === 'buy' ? 'var(--buy)' : 'var(--sell)')};
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.6px;
  cursor: pointer;
  text-transform: uppercase;

  &:hover { filter: brightness(1.1); }
  &:disabled { opacity: 0.45; cursor: not-allowed; }
`;

const ToolRow = styled.div`
  display: flex;
  gap: 4px;
  justify-content: flex-end;
`;

const IconBtn = styled.button`
  width: 26px;
  height: 26px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--border);
  border-radius: 3px;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
  &:hover { color: var(--text); border-color: var(--primary); }
  svg { width: 13px; height: 13px; }
`;

const Orders = styled.div`
  border-top: 1px solid var(--border);
  max-height: 160px;
  overflow-y: auto;
`;

const OrderRow = styled.div`
  display: grid;
  grid-template-columns: 52px 1fr auto auto;
  gap: 8px;
  align-items: center;
  padding: 7px 10px;
  border-bottom: 1px solid color-mix(in srgb, var(--border) 70%, transparent);
  font-size: 11px;
  font-family: var(--font-family-mono);

  .side {
    font-weight: 800;
    color: ${({ $side }) => ($side === 'buy' || $side === 'BUY' ? 'var(--buy)' : 'var(--sell)')};
  }
  .muted { color: var(--text-muted); font-size: 10px; }
`;

const Kill = styled.button`
  border: none;
  background: none;
  color: var(--text-muted);
  cursor: pointer;
  font-size: 10px;
  &:hover { color: var(--sell); }
`;

const fmt = (n) =>
  n == null || Number.isNaN(Number(n))
    ? '—'
    : formatDeskPrice(n);

function fillsForExport(fills) {
  return (fills || []).map((f) => ({
    id: f.id,
    symbol: f.symbol,
    type: String(f.side || '').toLowerCase(),
    quantity: f.qty,
    price: f.price,
    total: f.notional,
    timestamp: f.at ? new Date(f.at).toISOString() : '',
    pnl: f.pnl,
    status: 'filled',
    paper: true,
  }));
}

export default function TradingPanel({ symbol, lastPrice }) {
  const { isGuest } = useDeskAuth();
  const asset = symbol?.symbol || 'BTCUSD';
  const [book, setBook] = useState(() => snapshot());
  const [qty, setQty] = useState('0.01');
  const [price, setPrice] = useState('');
  const [orderType, setOrderType] = useState('market');
  const [riskPct, setRiskPct] = useState(() => String(loadRiskDesk(isGuest).riskPct || 1));
  const [stop, setStop] = useState('');
  const [target, setTarget] = useState('');

  useEffect(() => subscribePaper(setBook), []);

  useEffect(() => {
    if (lastPrice != null && Number.isFinite(lastPrice)) {
      setQuote(asset, { last: lastPrice, bid: lastPrice, ask: lastPrice });
      setPrice(formatTicketPrice(lastPrice));
    }
  }, [asset, lastPrice]);

  const place = (side) => {
    const quantity = parseFloat(qty);
    const px = orderType === 'market' && lastPrice != null ? Number(lastPrice) : parseFloat(price);

    if (!Validation.isValidQuantity(quantity)) {
      AlertManager.error('Quantity must be a positive number');
      return;
    }
    if (!Validation.isValidPrice(px)) {
      AlertManager.error('Price must be a positive number');
      return;
    }

    setQuote(asset, { last: px, bid: px, ask: px });
    const res = placeOrder({
      symbol: asset,
      side: side.toUpperCase(),
      type: orderType,
      qty: quantity,
      limitPrice: px,
      sl: stop,
      tp: target,
    });
    if (!res.ok) {
      AlertManager.error(res.error || 'Orden rechazada');
      return;
    }
    const risk = calcPositionSize({
      equity: snapshot().cash,
      riskPct,
      entry: px,
      stop: parseFloat(stop),
      target: parseFloat(target),
    });
    recordRiskTrade(risk.riskUsd || 0, isGuest);
    const b = riskBudget(loadRiskDesk(isGuest));
    if (b.stopTrading) AlertManager.warning('Risk desk: presupuesto o max trades — stop trading');
    AlertManager.success(`Paper ${side.toUpperCase()} ${quantity} ${asset} @ ${fmt(px)}`);
  };

  const pos = book.positions[asset];
  const exposure = Object.values(book.positions || {}).reduce(
    (s, p) => s + (Number(p?.qty) || 0) * (Number(p?.avg) || 0),
    0
  );
  const net = (Number(book.equity) || 0) - 10000;
  const entryPx = orderType === 'market' && lastPrice != null ? Number(lastPrice) : parseFloat(price);
  const risk = calcPositionSize({
    equity: book.cash,
    riskPct,
    entry: entryPx,
    stop: parseFloat(stop),
    target: parseFloat(target),
  });

  const rows = [
    ...(book.working || []).map((o) => ({ ...o, row: 'working' })),
    ...(book.fills || []).map((f) => ({ ...f, row: 'fill', type: f.side })),
  ];

  return (
    <Panel>
      <Head>
        <Title>Order ticket</Title>
        <Badge title="Simulación local · precios reales · sin broker">Simulación</Badge>
      </Head>
      <SimBanner>
        Solo simulación — fills al último {isLiveSymbol(asset) ? 'precio LIVE' : 'precio DELAYED'}, P&L en localStorage. No hay broker real.
      </SimBanner>


      <Stats>
        <Stat>
          <div className="k">Cash</div>
          <div className="v">${Number(book.cash || 0).toFixed(2)}</div>
        </Stat>
        <Stat>
          <div className="k">Exposure</div>
          <div className="v">${exposure.toFixed(2)}</div>
        </Stat>
        <Stat $tone={net >= 0 ? 'up' : 'down'}>
          <div className="k">Equity P&L</div>
          <div className="v">{`${net >= 0 ? '+' : ''}$${net.toFixed(2)}`}</div>
        </Stat>
      </Stats>

      <Body>
        <SymLine>
          <span className="sym">{asset}</span>
          <span className="px">Last {fmt(lastPrice)}</span>
        </SymLine>
        {pos && (
          <div style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: 'var(--font-family-mono)' }}>
            Pos {pos.side} {pos.qty} @ {fmt(pos.avg)}
            {' · '}
            <button
              type="button"
              style={{ background: 'none', border: 'none', color: 'var(--primary)', cursor: 'pointer', fontWeight: 700 }}
              onClick={() => {
                const res = flatten(asset);
                if (!res.ok) AlertManager.warning(res.error);
                else AlertManager.success(`Flatten ${asset}`);
              }}
            >
              Flatten
            </button>
          </div>
        )}

        <Row title="Los foros lo piden: sin size en $ no hay trade">
          <Field>
            Risk %
            <input type="number" min="0.1" step="0.1" value={riskPct} onChange={(e) => setRiskPct(e.target.value)} />
          </Field>
          <Field>
            Stop
            <input type="number" value={stop} onChange={(e) => setStop(e.target.value)} placeholder="SL price" />
          </Field>
        </Row>
        <Row>
          <Field>
            Target
            <input type="number" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="TP price" />
          </Field>
          <Field>
            Size (R)
            <input readOnly value={risk.size ? risk.size.toFixed(4) : '—'} />
          </Field>
        </Row>
        <div style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: 'var(--font-family-mono)' }}>
          Risk ${risk.riskUsd.toFixed(2)}
          {risk.rr ? ` · R:R 1:${risk.rr.toFixed(2)}` : ''}
          {' · '}
          <button
            type="button"
            style={{ background: 'none', border: 'none', color: 'var(--primary)', cursor: 'pointer', fontWeight: 700 }}
            onClick={() => risk.size && setQty(String(Number(risk.size.toFixed(6))))}
          >
            Apply size
          </button>
        </div>

        <Row>
          <Field>
            Type
            <select value={orderType} onChange={(e) => setOrderType(e.target.value)}>
              <option value="market">Market</option>
              <option value="limit">Limit</option>
            </select>
          </Field>
          <Field>
            Qty
            <input value={qty} onChange={(e) => setQty(e.target.value)} inputMode="decimal" />
          </Field>
        </Row>

        <Field>
          Price {orderType === 'market' ? '(filled at last)' : ''}
          <input
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            disabled={orderType === 'market'}
            inputMode="decimal"
          />
        </Field>

        <Actions>
          <SideBtn $side="buy" $active type="button" onClick={() => place('buy')}>
            Buy
          </SideBtn>
          <SideBtn $side="sell" $active type="button" onClick={() => place('sell')}>
            Sell
          </SideBtn>
        </Actions>

        <ToolRow>
          <IconBtn
            type="button"
            title="Export CSV"
            onClick={() => {
              const rowsCsv = fillsForExport(book.fills);
              if (!rowsCsv.length) {
                AlertManager.warning('No fills to export');
                return;
              }
              exportOrders(rowsCsv, 'csv');
              AlertManager.success('Paper fills exported');
            }}
          >
            <Download />
          </IconBtn>
          <IconBtn
            type="button"
            title="Reset paper book"
            onClick={() => {
              if (!window.confirm('¿Reiniciar simulación a $10,000? Mismo libro que FLOW.')) return;
              resetPaper();
              AlertManager.info('Paper book reset');
            }}
          >
            <Trash2 />
          </IconBtn>
        </ToolRow>
      </Body>

      <Orders>
        {!rows.length && (
          <div style={{ padding: 12, fontSize: 11, color: 'var(--text-muted)' }}>
            Aún no hay fills de simulación. FLOW y Chart comparten este libro.
          </div>
        )}
        {rows.slice(0, 12).map((o) => (
          <OrderRow key={o.id} $side={o.side || o.type}>
            <span className="side">{String(o.side || o.type || '').toUpperCase()}</span>
            <div>
              <div>{o.symbol}</div>
              <div className="muted">
                {o.qty || o.quantity} @ {fmt(o.price)}
                {o.row === 'working' ? ' · working' : ''}
              </div>
            </div>
            <span>${Number(o.notional || o.total || 0).toFixed(2)}</span>
            {o.row === 'working' ? (
              <Kill type="button" onClick={() => cancelOrder(o.id)}>
                ×
              </Kill>
            ) : (
              <span className="muted"> </span>
            )}
          </OrderRow>
        ))}
      </Orders>
    </Panel>
  );
}
