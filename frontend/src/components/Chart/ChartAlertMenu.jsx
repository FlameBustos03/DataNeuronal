import React, { useEffect, useMemo, useRef, useState } from 'react';
import styled from 'styled-components';
import { Bell, BellOff, BellRing, Plus, RotateCcw, Trash2, Volume2, VolumeX, X } from 'lucide-react';
import { useAlertRules } from '../../hooks/useAlertRules';
import { RULE_META, crossTypeFor, describeRule, needsValue } from '../../utils/alertEngine';
import {
  addAlertRule,
  updateAlertRule,
  removeAlertRule,
  loadAlertSound,
  saveAlertSound,
  consumeAlertMenuRequest,
  subscribeAlertMenuRequest,
} from '../../utils/alertRules';
import NotificationManager, { requestBrowserPermission } from '../../utils/notificationManager';
import { AlertManager } from '../../utils/alerts';
import { formatLocalTime } from '../../utils/localTime';

const Anchor = styled.div`
  position: relative;
  display: inline-flex;
`;

const Trigger = styled.button`
  height: 24px;
  padding: 0 8px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  border: 1px solid ${({ $open }) => ($open ? 'var(--primary)' : 'var(--border)')};
  border-radius: 3px;
  background: ${({ $open }) => ($open ? 'color-mix(in srgb, var(--primary) 16%, transparent)' : 'transparent')};
  color: ${({ $open }) => ($open ? 'var(--primary)' : 'var(--text-secondary)')};
  font-size: 10px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;

  &:hover { color: var(--text); border-color: var(--primary); }
  svg { width: 12px; height: 12px; }

  .count {
    min-width: 14px;
    height: 14px;
    padding: 0 3px;
    border-radius: 7px;
    background: var(--warning);
    color: #0b0e11;
    font-size: 9px;
    font-weight: 800;
    line-height: 14px;
    text-align: center;
  }
`;

const Pop = styled.div`
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 60;
  width: 320px;
  max-width: calc(100vw - 24px);
  max-height: min(560px, 75vh);
  display: flex;
  flex-direction: column;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 6px;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
  overflow: hidden;
`;

const PopHead = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border-bottom: 1px solid var(--border);
  background: var(--panel-header);

  .t { font-size: 12px; font-weight: 700; }
  .s { font-size: 10px; color: var(--text-muted); margin-top: 1px; font-family: var(--font-family-mono); }
`;

const IconBtn = styled.button`
  width: 24px;
  height: 24px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 3px;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
  flex-shrink: 0;

  &:hover { color: var(--text); background: var(--surface-light); }
  svg { width: 13px; height: 13px; }
`;

const Form = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border-bottom: 1px solid var(--border);
`;

const Field = styled.label`
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.4px;
  text-transform: uppercase;
  color: var(--text-muted);

  select, input {
    height: 30px;
    padding: 0 8px;
    background: var(--background);
    border: 1px solid var(--border);
    border-radius: 3px;
    color: var(--text);
    font-size: 12px;
    font-family: var(--font-family-mono);
    text-transform: none;
    letter-spacing: 0;
    &:focus { outline: none; border-color: var(--primary); }
  }
`;

const Chips = styled.div`
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
`;

const Chip = styled.button`
  height: 22px;
  padding: 0 8px;
  border: 1px solid var(--border);
  border-radius: 11px;
  background: transparent;
  color: var(--text-secondary);
  font-size: 10px;
  font-weight: 700;
  font-family: var(--font-family-mono);
  cursor: pointer;
  &:hover { border-color: var(--primary); color: var(--primary); }
`;

const Create = styled.button`
  height: 32px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border: none;
  border-radius: 3px;
  background: var(--primary);
  color: #fff;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  &:disabled { opacity: 0.45; cursor: not-allowed; }
  svg { width: 13px; height: 13px; }
`;

const Hint = styled.div`
  font-size: 10px;
  color: var(--text-muted);
  line-height: 1.35;
`;

const List = styled.div`
  flex: 1;
  min-height: 0;
  overflow-y: auto;
`;

const ListHead = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px 4px;
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.5px;
  text-transform: uppercase;
  color: var(--text-muted);

  button {
    border: none;
    background: none;
    color: var(--primary);
    font-size: 10px;
    font-weight: 700;
    cursor: pointer;
    text-transform: none;
    letter-spacing: 0;
  }
`;

const RuleRow = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 8px 6px 12px;
  opacity: ${({ $muted }) => ($muted ? 0.5 : 1)};
  border-left: 2px solid
    ${({ $state }) => ($state === 'triggered' ? 'var(--buy)' : $state === 'muted' ? 'var(--border)' : 'var(--warning)')};

  &:hover { background: var(--surface-light); }

  .body { flex: 1; min-width: 0; }
  .t {
    font-size: 11px;
    font-weight: 600;
    font-family: var(--font-family-mono);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .s { font-size: 9px; color: var(--text-muted); margin-top: 1px; }
`;

const Empty = styled.div`
  padding: 14px 12px;
  font-size: 11px;
  color: var(--text-muted);
  text-align: center;
`;

const Foot = styled.div`
  display: flex;
  gap: 6px;
  padding: 8px 12px;
  border-top: 1px solid var(--border);
  background: var(--panel-header);

  button {
    height: 24px;
    padding: 0 8px;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    border: 1px solid var(--border);
    border-radius: 3px;
    background: transparent;
    color: var(--text-secondary);
    font-size: 10px;
    font-weight: 600;
    cursor: pointer;
    &:hover { color: var(--text); border-color: var(--primary); }
    svg { width: 12px; height: 12px; }
  }
`;

const CONDITIONS = [
  { id: 'cross', label: 'Precio cruza' },
  { id: 'pct_move', label: RULE_META.pct_move.label },
  { id: 'breakout', label: RULE_META.breakout.label },
  { id: 'breakdown', label: RULE_META.breakdown.label },
  { id: 'retest', label: RULE_META.retest.label },
  { id: 'rsi_ob', label: RULE_META.rsi_ob.label },
  { id: 'rsi_os', label: RULE_META.rsi_os.label },
  { id: 'choch', label: RULE_META.choch.label },
  { id: 'fvg', label: RULE_META.fvg.label },
];

const roundPx = (n) => {
  const v = Number(n);
  if (!Number.isFinite(v)) return '';
  return String(Number(v.toFixed(v < 10 ? 4 : 2)));
};

function defaultValue(condition, lastPrice) {
  if (condition === 'cross') return roundPx(lastPrice);
  const d = RULE_META[condition]?.defaultValue;
  return d != null ? String(d) : '';
}

function stateLabel(r) {
  if (r.muted) return 'Pausada';
  if (r.state === 'triggered') {
    return r.triggeredAt ? `Disparada ${formatLocalTime(r.triggeredAt)}` : 'Disparada';
  }
  return 'Activa';
}

export default function ChartAlertMenu({ symbol, lastPrice, live }) {
  const rules = useAlertRules();
  const [open, setOpen] = useState(() => consumeAlertMenuRequest());
  const [condition, setCondition] = useState('cross');
  const [value, setValue] = useState(() => defaultValue('cross', lastPrice));
  const [message, setMessage] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [sound, setSound] = useState(() => loadAlertSound());
  const anchorRef = useRef(null);

  useEffect(
    () =>
      subscribeAlertMenuRequest(() => {
        consumeAlertMenuRequest();
        setOpen(true);
      }),
    []
  );

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (anchorRef.current && !anchorRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  // Re-seed the value from the live price when the menu opens or the symbol changes.
  useEffect(() => {
    if (open) setValue(defaultValue(condition, lastPrice));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, symbol]);

  const mine = useMemo(() => rules.filter((r) => r.symbol === symbol), [rules, symbol]);
  const others = rules.length - mine.length;
  const visible = showAll ? rules : mine;
  const armedHere = mine.filter((r) => !r.muted && r.state !== 'triggered').length;

  const ruleType = condition === 'cross' ? crossTypeFor(value, lastPrice) : condition;
  const wantsValue = condition === 'cross' || needsValue(condition);
  const numeric = Number(value);
  const valid = live && (!wantsValue || (Number.isFinite(numeric) && numeric > 0));

  const pickCondition = (c) => {
    setCondition(c);
    setValue(defaultValue(c, lastPrice));
  };

  const offset = (pct) => {
    if (!Number.isFinite(Number(lastPrice))) return;
    setValue(roundPx(Number(lastPrice) * (1 + pct / 100)));
  };

  const create = () => {
    if (!valid) return;
    const rule = addAlertRule({
      type: ruleType,
      symbol,
      threshold: wantsValue ? numeric : 0,
      priority: 'medium',
      message,
    });
    AlertManager.success(`Alerta creada · ${describeRule(rule)}`);
    setMessage('');
  };

  const askBrowser = async () => {
    const perm = await requestBrowserPermission();
    if (perm === 'granted') AlertManager.success('Notificaciones del navegador activadas');
    else if (perm === 'denied') AlertManager.warning('Permiso denegado — los avisos quedan dentro del desk');
    else if (perm === 'unsupported') AlertManager.warning('Este navegador no soporta notificaciones');
  };

  const recent = open ? NotificationManager.getRecent().slice(-3).reverse() : [];

  return (
    <Anchor ref={anchorRef}>
      <Trigger
        type="button"
        $open={open}
        onClick={() => setOpen((v) => !v)}
        title="Crear alerta en este símbolo"
        aria-expanded={open}
      >
        <Bell />
        Alerta
        {armedHere > 0 && <span className="count">{armedHere}</span>}
      </Trigger>

      {open && (
        <Pop role="dialog" aria-label={`Alertas de ${symbol}`}>
          <PopHead>
            <div>
              <div className="t">Crear alerta · {symbol}</div>
              <div className="s">Last {Number.isFinite(Number(lastPrice)) ? roundPx(lastPrice) : '—'}</div>
            </div>
            <IconBtn type="button" onClick={() => setOpen(false)} aria-label="Cerrar">
              <X />
            </IconBtn>
          </PopHead>

          <Form>
            <Field>
              Condición
              <select value={condition} onChange={(e) => pickCondition(e.target.value)}>
                {CONDITIONS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </Field>

            {wantsValue && (
              <Field>
                {condition === 'cross'
                  ? `Valor · ${ruleType === 'price_above' ? 'cruza arriba' : 'cruza abajo'}`
                  : RULE_META[condition]?.unit === '%'
                  ? 'Valor (%)'
                  : 'Nivel RSI'}
                <input
                  type="number"
                  inputMode="decimal"
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && create()}
                />
              </Field>
            )}

            {condition === 'cross' && (
              <Chips>
                {[-2, -1, -0.5, 0.5, 1, 2].map((p) => (
                  <Chip key={p} type="button" onClick={() => offset(p)}>
                    {p > 0 ? '+' : ''}
                    {p}%
                  </Chip>
                ))}
              </Chips>
            )}

            <Field>
              Mensaje (opcional)
              <input
                type="text"
                maxLength={140}
                placeholder="p. ej. revisar ruptura del rango"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                style={{ fontFamily: 'var(--font-family-primary)' }}
              />
            </Field>

            <Create type="button" disabled={!valid} onClick={create}>
              <Plus />
              Crear alerta
            </Create>
            {!live && <Hint>Las alertas solo se evalúan en símbolos LIVE (Binance).</Hint>}
            {live && <Hint>Se evalúa en vivo aunque cambies de pantalla. Una vez disparada, puedes reactivarla.</Hint>}
          </Form>

          <List>
            <ListHead>
              <span>{showAll ? `Todas las alertas (${rules.length})` : `Alertas de ${symbol} (${mine.length})`}</span>
              {(others > 0 || showAll) && (
                <button type="button" onClick={() => setShowAll((v) => !v)}>
                  {showAll ? `Solo ${symbol}` : `Ver todas (+${others})`}
                </button>
              )}
            </ListHead>
            {visible.length === 0 ? (
              <Empty>Sin alertas todavía.</Empty>
            ) : (
              visible.map((r) => (
                <RuleRow key={r.id} $muted={r.muted} $state={r.muted ? 'muted' : r.state}>
                  <div className="body">
                    <div className="t" title={describeRule(r)}>{describeRule(r)}</div>
                    <div className="s">
                      {stateLabel(r)}
                      {r.message ? ` · ${r.message}` : ''}
                    </div>
                  </div>
                  {r.state === 'triggered' && (
                    <IconBtn
                      type="button"
                      title="Reactivar"
                      onClick={() => updateAlertRule(r.id, { state: 'active', armedAt: Date.now(), triggeredAt: null })}
                    >
                      <RotateCcw />
                    </IconBtn>
                  )}
                  <IconBtn
                    type="button"
                    title={r.muted ? 'Reanudar' : 'Pausar'}
                    onClick={() => updateAlertRule(r.id, { muted: !r.muted })}
                  >
                    {r.muted ? <Bell /> : <BellOff />}
                  </IconBtn>
                  <IconBtn type="button" title="Eliminar" onClick={() => removeAlertRule(r.id)}>
                    <Trash2 />
                  </IconBtn>
                </RuleRow>
              ))
            )}

            {recent.length > 0 && (
              <>
                <ListHead>
                  <span>Últimos disparos</span>
                </ListHead>
                {recent.map((n) => (
                  <RuleRow key={n.id} $state="triggered">
                    <div className="body">
                      <div className="t" title={n.message}>{n.message}</div>
                      <div className="s">{n.time || ''}</div>
                    </div>
                  </RuleRow>
                ))}
              </>
            )}
          </List>

          <Foot>
            <button
              type="button"
              onClick={() => {
                saveAlertSound(!sound);
                setSound(!sound);
              }}
            >
              {sound ? <Volume2 /> : <VolumeX />}
              {sound ? 'Sonido' : 'Silencio'}
            </button>
            <button type="button" onClick={askBrowser}>
              <BellRing />
              Avisos del navegador
            </button>
          </Foot>
        </Pop>
      )}
    </Anchor>
  );
}
