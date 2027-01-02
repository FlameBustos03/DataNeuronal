import React, { useEffect, useMemo, useRef, useState } from 'react';
import styled from 'styled-components';
import { calcPositionSize } from '../../utils/riskCalc';
import { formatTicketPrice } from '../../utils/formatPrice';
import {
  placeOrder,
  flatten,
  cancelAll,
  snapshot,
  subscribePaper,
  resetPaper,
  unrealized,
  setQuote,
} from '../../utils/paperEngine';
import { AlertManager } from '../../utils/alerts';
import { recordRiskTrade, loadRiskDesk, riskBudget } from '../../utils/riskDesk';

const Box = styled.aside`
  grid-area: ticket;
  width: 100%;
  max-width: 220px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  background: var(--surface);
  border-left: 1px solid var(--border);
  min-height: 0;
  overflow: hidden;

  @media (max-width: 720px) {
    max-width: none;
    border-left: none;
    border-top: 1px solid var(--border);
    max-height: 34vh;
  }
`;

const Head = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 26px;
  padding: 0 8px;
  background: var(--panel-header);
  border-bottom: 1px solid var(--border);
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.5px;
  text-transform: uppercase;
  color: var(--text-secondary);
  flex-shrink: 0;
`;

const Paper = styled.span`
  color: var(--warning);
  border: 1px solid currentColor;
  border-radius: 2px;
  padding: 1px 5px;
  font-size: 9px;
`;

const Stats = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr 1fr;
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
  .c {
    padding: 4px 6px;
    border-right: 1px solid var(--border);
    &:last-child { border-right: none; }
  }
  .k { font-size: 8px; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.4px; }
  .v { margin-top: 1px; font-size: 11px; font-weight: 700; font-family: var(--font-family-mono); }
`;

const Body = styled.div`
  padding: 6px 8px 8px;
  display: flex;
  flex-direction: column;
  gap: 5px;
  overflow-y: auto;
  min-height: 0;
`;

const Field = styled.label`
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 8px;
  font-weight: 700;
  letter-spacing: 0.35px;
  text-transform: uppercase;
  color: var(--text-muted);

  input, select {
    height: 22px;
    padding: 0 6px;
    border: 1px solid var(--border);
    border-radius: 3px;
    background: var(--background);
    color: var(--text);
    font-size: 11px;
    font-family: var(--font-family-mono);
    &:focus { outline: none; border-color: var(--primary); }
    &:disabled { opacity: 0.5; }
  }
`;

const Row = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
`;

const Sides = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 5px;
`;

const Side = styled.button`
  height: 24px;
  border: 1px solid ${({ $on, $s }) => ($on ? ($s === 'BUY' ? 'var(--buy)' : 'var(--sell)') : 'var(--border)')};
  background: ${({ $on, $s }) =>
    $on
      ? $s === 'BUY'
        ? 'color-mix(in srgb, var(--buy) 18%, transparent)'
        : 'color-mix(in srgb, var(--sell) 18%, transparent)'
      : 'transparent'};
  color: ${({ $s }) => ($s === 'BUY' ? 'var(--buy)' : 'var(--sell)')};
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.5px;
  border-radius: 3px;
  cursor: pointer;
`;

const Go = styled.button`
  height: 28px;
  border: none;
  border-radius: 3px;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.4px;
  cursor: pointer;
  color: #fff;
  background: ${({ $s }) => ($s === 'BUY' ? 'var(--buy)' : 'var(--sell)')};
  &:disabled { opacity: 0.4; cursor: not-allowed; }
`;

const Ghost = styled.button`
  height: 22px;
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text-secondary);
  font-size: 9px;
  font-weight: 700;
  border-radius: 3px;
  cursor: pointer;
  &:hover { color: var(--text); border-color: var(--primary); }
`;

const Hint = styled.div`
  font-size: 9px;
  font-family: var(--font-family-mono);
  color: var(--text-muted);
  line-height: 1.3;
`;

const fmt = (n, d = 2) => (Number.isFinite(n) ? Number(n).toFixed(d) : '—');

export default function FlowTicket({
  symbol,
  last,
  bid,
  ask,
  preloadSide,
  preloadPrice,
  onAddToNotebook,
  isGuest = false,
}) {
  const [book, setBook] = useState(() => snapshot());
  const [side, setSide] = useState(preloadSide === 'SELL' ? 'SELL' : 'BUY');
  const [type, setType] = useState('market');
  const [qty, setQty] = useState('0.01');
  const [limit, setLimit] = useState('');
  const [stop, setStop] = useState('');
  const [sl, setSl] = useState('');
  const [tp, setTp] = useState('');
  const [riskPct, setRiskPct] = useState(() => String(loadRiskDesk(isGuest).riskPct || 1));
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  useEffect(() => subscribePaper(setBook), []);

  useEffect(() => {
    if (preloadSide === 'BUY' || preloadSide === 'SELL') setSide(preloadSide);
  }, [preloadSide, symbol]);

  useEffect(() => {
    if (Number.isFinite(preloadPrice)) {
      setLimit(formatTicketPrice(preloadPrice));
      setType((t) => (t === 'market' ? 'limit' : t));
    }
  }, [preloadPrice]);

  useEffect(() => {
    if (Number.isFinite(last) && !limit) {
      setLimit(formatTicketPrice(last));
    }
  }, [symbol, last, limit]);

  const pos = book.positions[symbol];
  const uPnl = unrealized(symbol);
  const entry = type === 'market' ? last : Number(limit);
  const risk = useMemo(
    () =>
      calcPositionSize({
        equity: book.cash,
        riskPct,
        entry,
        stop: Number(sl),
        target: Number(tp),
      }),
    [book.cash, riskPct, entry, sl, tp]
  );

  const send = (forcedSide, forcedType) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    if (!Number.isFinite(last) && Number(limit) > 0) {
      setQuote(symbol, { last: Number(limit), bid: Number(limit), ask: Number(limit) });
    }
    const res = placeOrder({
      symbol,
      side: forcedSide || side,
      type: forcedType || type,
      qty,
      limitPrice: limit,
      stopPrice: stop,
      sl,
      tp,
    });
    if (!res.ok) AlertManager.error(res.error || 'Orden rechazada');
    else {
      AlertManager.success(`PAPER ${res.status?.toUpperCase()} · ${forcedSide || side} ${qty} ${symbol}`);
      recordRiskTrade(risk.riskUsd || 0, isGuest);
      const b = riskBudget(loadRiskDesk(isGuest));
      if (b.stopTrading) AlertManager.warning('Risk desk: presupuesto o max trades — stop trading');
      else if (b.warn) AlertManager.warning('Risk desk: cerca del límite diario');
    }
    setTimeout(() => {
      busyRef.current = false;
      setBusy(false);
    }, 400);
  };

  const doFlat = () => {
    const res = flatten(symbol);
    if (!res.ok) AlertManager.warning(res.error);
    else {
      AlertManager.success(`Flatten ${symbol}`);
      onAddToNotebook?.({
        symbol,
        source: 'flow',
        setup: 'flatten',
        title: `${symbol} · flatten`,
        notes: 'Cierre paper — registra el % en Notebook.',
      });
    }
  };

  const dec = last >= 10 ? 2 : 4;

  return (
    <Box>
      <Head>
        Ticket
        <Paper>PAPER</Paper>
      </Head>
      <Stats>
        <div className="c">
          <div className="k">Cash</div>
          <div className="v">${fmt(book.cash)}</div>
        </div>
        <div className="c">
          <div className="k">Equity</div>
          <div className="v">${fmt(book.equity)}</div>
        </div>
        <div className="c">
          <div className="k">uPnL</div>
          <div className="v" style={{ color: uPnl >= 0 ? 'var(--buy)' : 'var(--sell)' }}>
            {uPnl >= 0 ? '+' : ''}
            {fmt(uPnl)}
          </div>
        </div>
      </Stats>
      <Body>
        <div style={{ fontFamily: 'var(--font-family-mono)', fontSize: 11, fontWeight: 700 }}>
          {symbol}
          <span style={{ color: 'var(--text-muted)', fontWeight: 500, marginLeft: 6, fontSize: 10 }}>
            {fmt(last, dec)} · {fmt(bid, dec)}/{fmt(ask, dec)}
          </span>
        </div>
        {pos && (
          <Hint>
            Pos {pos.side} {pos.qty} @ {fmt(pos.avg, dec)}
            {pos.sl ? ` · SL ${fmt(pos.sl, dec)}` : ''}
            {pos.tp ? ` · TP ${fmt(pos.tp, dec)}` : ''}
          </Hint>
        )}

        <Sides>
          <Side type="button" $s="BUY" $on={side === 'BUY'} onClick={() => setSide('BUY')}>BUY</Side>
          <Side type="button" $s="SELL" $on={side === 'SELL'} onClick={() => setSide('SELL')}>SELL</Side>
        </Sides>

        <Row>
          <Field>
            Tipo
            <select value={type} onChange={(e) => setType(e.target.value)}>
              <option value="market">Market</option>
              <option value="limit">Limit</option>
              <option value="stop">Stop</option>
              <option value="stop_limit">Stop-Limit</option>
            </select>
          </Field>
          <Field>
            Size
            <input value={qty} onChange={(e) => setQty(e.target.value)} inputMode="decimal" />
          </Field>
        </Row>

        {(type === 'limit' || type === 'stop_limit') && (
          <Field>
            Limit
            <input value={limit} onChange={(e) => setLimit(e.target.value)} inputMode="decimal" />
          </Field>
        )}
        {(type === 'stop' || type === 'stop_limit') && (
          <Field>
            Stop
            <input value={stop} onChange={(e) => setStop(e.target.value)} inputMode="decimal" />
          </Field>
        )}

        <Row>
          <Field>
            SL
            <input value={sl} onChange={(e) => setSl(e.target.value)} placeholder="opcional" />
          </Field>
          <Field>
            TP
            <input value={tp} onChange={(e) => setTp(e.target.value)} placeholder="opcional" />
          </Field>
        </Row>

        <Row>
          <Field>
            Risk %
            <input value={riskPct} onChange={(e) => setRiskPct(e.target.value)} />
          </Field>
          <Field>
            Size (R)
            <input
              readOnly
              value={risk.size ? risk.size.toFixed(6) : '—'}
              title="Aplica size desde riesgo"
            />
          </Field>
        </Row>
        <Hint>
          Riesgo ${fmt(risk.riskUsd)}
          {risk.rr ? ` · R:R 1:${risk.rr.toFixed(2)}` : ''}
          {' · '}
          <button
            type="button"
            style={{ background: 'none', border: 'none', color: 'var(--primary)', cursor: 'pointer', fontWeight: 700 }}
            onClick={() => risk.size && setQty(String(Number(risk.size.toFixed(6))))}
          >
            Apply
          </button>
        </Hint>

        <Row>
          <Go type="button" $s="BUY" disabled={busy} onClick={() => send('BUY', 'market')}>
            BUY MKT
          </Go>
          <Go type="button" $s="SELL" disabled={busy} onClick={() => send('SELL', 'market')}>
            SELL MKT
          </Go>
        </Row>
        <Row>
          <Ghost type="button" disabled={busy} onClick={() => send('BUY', 'limit')}>BUY LMT</Ghost>
          <Ghost type="button" disabled={busy} onClick={() => send('SELL', 'limit')}>SELL LMT</Ghost>
        </Row>
        <Row>
          <Ghost type="button" onClick={doFlat}>Flatten</Ghost>
          <Ghost type="button" onClick={() => { cancelAll(symbol); AlertManager.info('Working canceladas'); }}>
            Cancel
          </Ghost>
        </Row>
        <Row>
          <Ghost
            type="button"
            title="Join bid"
            onClick={() => {
              if (bid) {
                setLimit(String(bid));
                setType('limit');
                setSide('BUY');
              }
            }}
          >
            Join bid
          </Ghost>
          <Ghost
            type="button"
            title="Join ask"
            onClick={() => {
              if (ask) {
                setLimit(String(ask));
                setType('limit');
                setSide('SELL');
              }
            }}
          >
            Join ask
          </Ghost>
        </Row>
        <Hint>
          B/S precarga · Esc cancela ·{' '}
          <button
            type="button"
            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 0 }}
            onClick={() => {
              if (window.confirm('Reset paper a $10,000?')) resetPaper();
            }}
          >
            reset
          </button>
        </Hint>
      </Body>
    </Box>
  );
}
