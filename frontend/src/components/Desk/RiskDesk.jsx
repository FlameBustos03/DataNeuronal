import React, { useEffect, useMemo, useState } from 'react';
import styled from 'styled-components';
import { ShieldAlert, BookOpen } from 'lucide-react';
import {
  loadRiskDesk,
  saveRiskDesk,
  riskBudget,
  deskPosition,
  recordRiskTrade,
  subscribeRiskDesk,
} from '../../utils/riskDesk';
import { Chip, GhostBtn, Note } from '../common/PageShell';

const Box = styled.div`
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  background: var(--surface);
  border-top: 1px solid var(--border);
  font-size: 11px;
`;

const Grid = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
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
  input {
    height: 22px;
    padding: 0 6px;
    border: 1px solid var(--border);
    border-radius: 3px;
    background: var(--background);
    color: var(--text);
    font-size: 11px;
    font-family: var(--font-family-mono);
  }
`;

const Meter = styled.div`
  height: 4px;
  background: var(--border);
  border-radius: 2px;
  overflow: hidden;
  div {
    height: 100%;
    width: ${({ $pct }) => Math.min(100, Math.max(0, $pct))}%;
    background: ${({ $stop, $warn }) => ($stop ? 'var(--sell)' : $warn ? 'var(--warning)' : 'var(--buy)')};
  }
`;

const Warn = styled.div`
  padding: 6px 8px;
  border: 1px solid var(--warning);
  background: color-mix(in srgb, var(--warning) 12%, transparent);
  color: var(--warning);
  font-size: 10.5px;
  font-weight: 700;
  line-height: 1.35;
`;

export default function RiskDesk({
  compact = false,
  isGuest = false,
  entry,
  stop,
  target,
  onApplySize,
  onAddToNotebook,
  symbol,
}) {
  const [state, setState] = useState(() => loadRiskDesk(isGuest));

  useEffect(() => subscribeRiskDesk((s) => s && setState(s)), []);

  const patch = (partial) => {
    const next = { ...loadRiskDesk(isGuest), ...partial };
    setState(saveRiskDesk(next, isGuest));
  };

  const budget = riskBudget(state);
  const pos = useMemo(
    () => deskPosition(state, { entry, stop, target }),
    [state, entry, stop, target]
  );

  return (
    <Box data-testid="risk-desk">
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <ShieldAlert size={12} color="var(--warning)" />
        <strong style={{ fontSize: 10, letterSpacing: 0.4, textTransform: 'uppercase' }}>Risk Desk</strong>
        <Chip $tone={budget.stopTrading ? 'down' : budget.warn ? 'warn' : 'up'} style={{ marginLeft: 'auto' }}>
          {budget.stopTrading ? 'STOP' : `${budget.pctUsed.toFixed(0)}% día`}
        </Chip>
      </div>
      <Grid>
        <Field>
          Account $
          <input
            value={state.accountSize}
            onChange={(e) => patch({ accountSize: Number(e.target.value) || 0 })}
            inputMode="decimal"
          />
        </Field>
        <Field>
          Risk % / trade
          <input
            value={state.riskPct}
            onChange={(e) => patch({ riskPct: Number(e.target.value) || 0 })}
            inputMode="decimal"
          />
        </Field>
        {!compact && (
          <>
            <Field>
              Daily budget %
              <input
                value={state.dailyBudgetPct}
                onChange={(e) => patch({ dailyBudgetPct: Number(e.target.value) || 0 })}
                inputMode="decimal"
              />
            </Field>
            <Field>
              Max trades / day
              <input
                value={state.maxTrades}
                onChange={(e) => patch({ maxTrades: Number(e.target.value) || 0 })}
                inputMode="numeric"
              />
            </Field>
          </>
        )}
      </Grid>
      <Meter $pct={budget.pctUsed} $stop={budget.stopTrading} $warn={budget.warn}>
        <div />
      </Meter>
      <div style={{ fontFamily: 'var(--font-family-mono)', fontSize: 10, color: 'var(--text-secondary)' }}>
        Size {pos.size ? pos.size.toFixed(6) : '—'} · riesgo ${pos.riskUsd.toFixed(0)}
        {pos.rr ? ` · R:R 1:${pos.rr.toFixed(2)}` : ''}
        {' · '}
        {budget.trades}/{budget.maxT} trades
      </div>
      {budget.warn && !budget.stopTrading && (
        <Warn>Soft warning: cerca del presupuesto diario o del tope de trades. El desk no bloquea — tú decides.</Warn>
      )}
      {budget.stopTrading && (
        <Warn>
          Stop trading (regla desk): presupuesto diario o max trades rotos. Reset al cambiar de día, o baja el
          usado a mano.
        </Warn>
      )}
      <div style={{ display: 'flex', gap: 4 }}>
        {onApplySize && (
          <GhostBtn
            type="button"
            disabled={!pos.size}
            onClick={() => onApplySize(pos.size)}
            title="Empuja el size al ticket FLOW"
          >
            Apply size
          </GhostBtn>
        )}
        <GhostBtn
          type="button"
          onClick={() => {
            recordRiskTrade(pos.riskUsd || 0, isGuest);
            setState(loadRiskDesk(isGuest));
          }}
        >
          Log risk
        </GhostBtn>
        {onAddToNotebook && (
          <GhostBtn
            type="button"
            onClick={() =>
              onAddToNotebook({
                symbol,
                source: 'risk',
                setup: 'risk-desk',
                title: `${symbol || ''} · cierre / risk`,
                notes: `Riesgo $${pos.riskUsd.toFixed(2)} · ${budget.trades} trades · ${budget.pctUsed.toFixed(0)}% presupuesto`,
              })
            }
          >
            <BookOpen size={11} /> Notebook
          </GhostBtn>
        )}
      </div>
      {isGuest && <Note>Guest: reglas de riesgo viven en esta pestaña.</Note>}
    </Box>
  );
}
