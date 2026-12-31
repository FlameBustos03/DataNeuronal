import React, { useMemo, useState } from 'react';
import styled from 'styled-components';
import { Bell, BookOpen, ChevronDown, ChevronUp, Target, Waves } from 'lucide-react';
import { getConfluence, subscribeConfluence } from '../../utils/confluenceBus';
import { sideFromAction } from '../../utils/confluence';
import { armQuickAlert } from '../../utils/alertRules';
import { AlertManager } from '../../utils/alerts';
import { isLiveSymbol } from '../../hooks/useLiveMarket';
import { formatLocalTime } from '../../utils/localTime';

const Wrap = styled.div`
  flex-shrink: 0;
  border-bottom: 1px solid var(--border);
  background: ${({ $tone }) =>
    $tone === 'up'
      ? 'color-mix(in srgb, var(--buy) 8%, var(--surface))'
      : $tone === 'down'
      ? 'color-mix(in srgb, var(--sell) 8%, var(--surface))'
      : $tone === 'mixed'
      ? 'color-mix(in srgb, var(--warning) 10%, var(--surface))'
      : 'var(--surface)'};
`;

const Row = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 32px;
  padding: 4px 10px;
  min-width: 0;
`;

const Action = styled.span`
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.3px;
  font-family: var(--font-family-mono);
  color: ${({ $tone }) =>
    $tone === 'up' ? 'var(--buy)' : $tone === 'down' ? 'var(--sell)' : $tone === 'mixed' ? 'var(--warning)' : 'var(--text-muted)'};
  flex-shrink: 0;
`;

const Score = styled.span`
  font-size: 10px;
  font-weight: 700;
  font-family: var(--font-family-mono);
  color: var(--text-secondary);
  flex-shrink: 0;
`;

const Track = styled.div`
  width: 56px;
  height: 4px;
  border-radius: 2px;
  background: var(--border);
  overflow: hidden;
  flex-shrink: 0;
  div {
    height: 100%;
    width: ${({ $pct }) => Math.max(4, Math.min(100, $pct || 0))}%;
    background: ${({ $tone }) =>
      $tone === 'up' ? 'var(--buy)' : $tone === 'down' ? 'var(--sell)' : $tone === 'mixed' ? 'var(--warning)' : 'var(--text-muted)'};
  }
`;

const Hint = styled.span`
  font-size: 11px;
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
  flex: 1;
`;

const Actions = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
  flex-shrink: 0;
`;

const Btn = styled.button`
  height: 22px;
  padding: 0 7px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: 1px solid var(--border);
  border-radius: 3px;
  background: transparent;
  color: var(--text-secondary);
  font-size: 10px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
  svg { width: 11px; height: 11px; }
  &:hover { color: var(--primary); border-color: var(--primary); }
  &:disabled { opacity: 0.4; cursor: not-allowed; }
`;

const Detail = styled.div`
  padding: 0 10px 8px;
  display: grid;
  gap: 6px;
`;

const Reasons = styled.ul`
  margin: 0;
  padding: 0 0 0 16px;
  font-size: 11px;
  color: var(--text-secondary);
  line-height: 1.45;
  li { margin: 0 0 2px; }
`;

const Inv = styled.p`
  margin: 0;
  font-size: 10.5px;
  color: var(--warning);
  line-height: 1.4;
  b { color: var(--text); }
`;

const Meta = styled.div`
  font-size: 9px;
  font-family: var(--font-family-mono);
  color: var(--text-muted);
`;

export default function ConfluenceStrip({
  symbol,
  verdict: verdictProp,
  compact = false,
  onAddToNotebook,
  onOpenFlow,
  onOpenQuant,
  lastPrice,
}) {
  const [open, setOpen] = useState(!compact);
  const [bus, setBus] = useState(() => (symbol ? getConfluence(symbol) : null));

  React.useEffect(() => {
    if (!symbol) return undefined;
    setBus(getConfluence(symbol));
    return subscribeConfluence((v) => {
      if (v?.symbol === String(symbol).toUpperCase()) setBus(v);
    });
  }, [symbol]);

  const v = bus?.action ? bus : verdictProp;
  const tone = v?.tone || 'neutral';
  const action = v?.action || 'ESPERAR';
  const reasons = (v?.reasons || []).slice(0, 5);

  const when = useMemo(() => {
    if (!v?.updatedAt) return '';
    return formatLocalTime(v.updatedAt);
  }, [v?.updatedAt]);

  if (!v && !symbol) return null;

  const armFromConfluence = () => {
    const sym = symbol || v?.symbol;
    if (!sym || !isLiveSymbol(sym)) {
      AlertManager.warning('Alertas live solo en símbolos Binance');
      return;
    }
    const type = action === 'COMPRA' ? 'pct_move' : action === 'VENTA' ? 'pct_move' : 'pct_move';
    const threshold = action === 'COMPRA' ? 1 : action === 'VENTA' ? 1 : 2;
    armQuickAlert({ type, symbol: sym, threshold, priority: action === 'ESPERAR' ? 'low' : 'high' });
    AlertManager.success(`Alert · ${sym} · ${action}`);
  };

  const toNotebook = () => {
    const sym = symbol || v?.symbol;
    onAddToNotebook?.({
      symbol: sym,
      side: sideFromAction(action),
      setup: 'confluence',
      source: v?.origin || 'confluence',
      confluences: ['confluence', v?.origin].filter(Boolean),
      title: `${sym} · ${action}`,
      notes: [
        `Score ${v?.score100 ?? '—'} · convicción ${v?.confidence ?? '—'}%`,
        ...(reasons || []).map((r) => `- ${r}`),
        v?.invalidation ? `Invalidación: ${v.invalidation}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
    });
  };

  return (
    <Wrap $tone={tone} data-testid="confluence-strip">
      <Row>
        <Target size={12} color="var(--text-muted)" />
        <Action $tone={tone}>
          {action}
          {v?.interval ? ` · ${v.interval}` : ''}
        </Action>
        <Score>
          {v?.score100 ?? '—'}
          <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}> /100</span>
        </Score>
        <Track $pct={v?.score100 ?? 50} $tone={tone}>
          <div />
        </Track>
        <Hint title={reasons[0] || v?.invalidation || ''}>
          {reasons[0] || v?.invalidation || 'Sin confluencia todavía'}
        </Hint>
        <Actions>
          <Btn type="button" onClick={armFromConfluence} disabled={!isLiveSymbol(symbol || v?.symbol)} title="Create Alert from confluence">
            <Bell /> Alert
          </Btn>
          {onAddToNotebook && (
            <Btn type="button" onClick={toNotebook} title="Add to Notebook">
              <BookOpen /> Note
            </Btn>
          )}
          {onOpenFlow && (
            <Btn
              type="button"
              onClick={() => onOpenFlow(symbol || v?.symbol, sideFromAction(action) ? { side: sideFromAction(action) } : {})}
              title="FLOW ticket"
            >
              <Waves /> FLOW
            </Btn>
          )}
          <Btn type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} title="Razones e invalidación">
            {open ? <ChevronUp /> : <ChevronDown />}
          </Btn>
        </Actions>
      </Row>
      {open && (
        <Detail>
          <Reasons>
            {(reasons.length ? reasons : ['Sin razones suficientes — ESPERAR.']).map((r) => (
              <li key={r}>{r}</li>
            ))}
          </Reasons>
          {v?.invalidation && (
            <Inv>
              <b>Invalidación:</b> {v.invalidation}
            </Inv>
          )}
          <Meta>
            {symbol || v?.symbol || '—'}
            {when ? ` · ${when}` : ''}
            {v?.origin ? ` · ${v.origin}` : ''}
            {Number.isFinite(lastPrice) ? ` · last ${lastPrice}` : ''}
            {' · un veredicto por símbolo'}
          </Meta>
        </Detail>
      )}
    </Wrap>
  );
}
