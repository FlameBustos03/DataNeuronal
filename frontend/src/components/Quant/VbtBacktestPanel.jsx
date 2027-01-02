import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import styled from 'styled-components';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Legend,
} from 'recharts';
import { Play } from 'lucide-react';
import {
  VBT_DEFAULTS,
  VBT_INTERVALS,
  VBT_PERIODS,
  VBT_STRATEGIES,
  formatNum,
  formatPct,
  validateVbtForm,
} from '../../utils/vbtBacktest';

const API = process.env.REACT_APP_API_URL || 'http://localhost:5001/api';

const Card = styled.section`
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 12px 14px 10px;
  margin-top: 12px;
  min-width: 0;
`;

const Head = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 10px;
  flex-wrap: wrap;

  h2 {
    margin: 0;
    font-size: 12px;
    font-weight: 800;
    letter-spacing: 0.4px;
    text-transform: uppercase;
    color: var(--text-secondary);
  }
  .note {
    font-size: 10px;
    color: var(--text-muted);
    font-weight: 600;
  }
`;

const Badge = styled.span`
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.5px;
  padding: 2px 6px;
  border-radius: 4px;
  border: 1px solid ${({ $live }) => ($live ? 'var(--buy)' : 'var(--warning, #f0b90b)')};
  color: ${({ $live }) => ($live ? 'var(--buy)' : 'var(--warning, #f0b90b)')};
`;

const Form = styled.form`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
  gap: 8px 10px;
  align-items: start;
  margin-bottom: 10px;
`;

const Field = styled.div`
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;

  label, .lbl {
    font-size: 9px;
    font-weight: 800;
    letter-spacing: 0.5px;
    text-transform: uppercase;
    color: var(--text-muted);
  }
  input, select {
    width: 100%;
    box-sizing: border-box;
    background: var(--surface-light);
    border: 1px solid ${({ $invalid }) => ($invalid ? 'var(--sell)' : 'var(--border)')};
    color: var(--text);
    border-radius: 4px;
    padding: 6px 8px;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }
  input:focus-visible, select:focus-visible {
    outline: 2px solid var(--primary);
    outline-offset: 1px;
  }
  .err {
    font-size: 10px;
    color: var(--sell);
    line-height: 1.3;
  }
  .hint {
    font-size: 9px;
    color: var(--text-muted);
  }
`;

const Check = styled.label`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  color: var(--text-secondary);
  padding: 6px 0;
  cursor: pointer;
  input { accent-color: var(--primary); width: auto; }
`;

const Run = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border: 1px solid var(--primary);
  background: var(--primary);
  color: #fff;
  border-radius: 4px;
  padding: 6px 12px;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  align-self: end;
  min-height: 30px;
  svg { width: 13px; height: 13px; }
  &:disabled { opacity: 0.55; cursor: not-allowed; }
  &:focus-visible { outline: 2px solid var(--text); outline-offset: 2px; }
`;

const TableWrap = styled.div`
  width: 100%;
  overflow-x: auto;
`;

const Table = styled.table`
  width: 100%;
  border-collapse: collapse;
  margin: 8px 0 4px;
  font-size: 11px;

  th, td {
    text-align: left;
    padding: 6px 8px;
    border-bottom: 1px solid var(--border);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  th {
    font-size: 9px;
    font-weight: 800;
    letter-spacing: 0.4px;
    text-transform: uppercase;
    color: var(--text-muted);
  }
  td.num, th.num { text-align: right; }
  td.up { color: var(--buy); font-weight: 700; }
  td.down { color: var(--sell); font-weight: 700; }
  tr.sel td { background: var(--surface-light); }
`;

const ChartBox = styled.div`
  height: 190px;
  width: 100%;
  margin-top: 4px;
`;

const DdBox = styled.div`
  height: 110px;
  width: 100%;
`;

const Foot = styled.p`
  margin: 8px 0 0;
  font-size: 10px;
  color: var(--text-muted);
  line-height: 1.35;
`;

const Err = styled.div`
  font-size: 12px;
  color: var(--sell);
  padding: 8px 0;
`;

function toneClass(v) {
  const n = Number(v);
  if (v == null || !Number.isFinite(n) || n === 0) return 'num';
  return n > 0 ? 'num up' : 'num down';
}

export function comboLabel(strategy, params) {
  if (!params || strategy === 'buy_hold') return 'Buy & hold';
  if (strategy === 'sma_cross') return `SMA ${params.fast}/${params.slow}`;
  return `RSI ${params.rsi_window} · ${params.rsi_lower}/${params.rsi_upper}`;
}

const METRIC_ROWS = [
  ['Retorno', 'total_return', 'pct'],
  ['Max drawdown', 'max_drawdown', 'pct'],
  ['Sharpe (anualizado)', 'sharpe', 'num'],
  ['Trades', 'trades', 'int'],
  ['Win rate', 'win_rate', 'pct'],
  ['Comisiones pagadas', 'fees_paid', 'cost'],
];

function fmtMetric(v, kind) {
  if (kind === 'cost') return v == null || !Number.isFinite(Number(v)) ? '—' : `${(Number(v) * 100).toFixed(2)}%`;
  if (kind === 'pct') return formatPct(v);
  if (kind === 'int') return v == null ? '—' : String(v);
  return formatNum(v);
}

function MetricRows({ data }) {
  const sel = data.selected;
  const bh = data.buy_hold;
  const toned = (key) => key === 'total_return' || key === 'max_drawdown';
  return (
    <TableWrap>
      <Table aria-label="VectorBT metrics: training, out-of-sample and buy and hold">
        <thead>
          <tr>
            <th>Métrica</th>
            <th className="num">Entrenamiento</th>
            <th className="num">Fuera de muestra</th>
            <th className="num">B&amp;H entren.</th>
            <th className="num">B&amp;H fuera de muestra</th>
          </tr>
        </thead>
        <tbody>
          {METRIC_ROWS.map(([label, key, kind]) => (
            <tr key={key}>
              <td>{label}</td>
              <td className={toned(key) ? toneClass(sel.train[key]) : 'num'}>{fmtMetric(sel.train[key], kind)}</td>
              <td className={toned(key) ? toneClass(sel.test[key]) : 'num'}>{fmtMetric(sel.test[key], kind)}</td>
              <td className={toned(key) ? toneClass(bh.train[key]) : 'num'}>{fmtMetric(bh.train[key], kind)}</td>
              <td className={toned(key) ? toneClass(bh.test[key]) : 'num'}>{fmtMetric(bh.test[key], kind)}</td>
            </tr>
          ))}
        </tbody>
      </Table>
    </TableWrap>
  );
}

export default function VbtBacktestPanel({ symbol = 'BTCUSD' }) {
  const uid = useId();
  const [form, setForm] = useState(() => ({ ...VBT_DEFAULTS, symbol: symbol || 'BTC' }));
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const abortRef = useRef(null);

  useEffect(() => {
    setForm((f) => ({ ...f, symbol: symbol || 'BTC' }));
  }, [symbol]);

  const check = useMemo(() => validateVbtForm(form), [form]);

  const set = (key) => (e) => {
    const value = e?.target?.type === 'checkbox' ? e.target.checked : e.target.value;
    setForm((f) => ({ ...f, [key]: value }));
  };

  const run = useCallback(async (params) => {
    abortRef.current?.abort?.();
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    abortRef.current = controller;
    setLoading(true);
    setError('');
    try {
      const q = new URLSearchParams(params);
      const timer = setTimeout(() => controller?.abort?.(), 60000);
      const res = await fetch(`${API}/analysis/vbt-backtest?${q.toString()}`, { signal: controller?.signal });
      clearTimeout(timer);
      let json = null;
      try { json = await res.json(); } catch { json = null; }
      if (!res.ok) throw new Error(json?.error || `HTTP ${res.status}`);
      if (controller === abortRef.current) setData(json);
    } catch (e) {
      if (controller !== abortRef.current && e?.name === 'AbortError') return;
      setError(e?.name === 'AbortError' ? 'El backtest tardó demasiado.' : (e?.message || 'Backtest no disponible'));
      setData(null);
    } finally {
      if (controller === abortRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const initial = validateVbtForm({ ...VBT_DEFAULTS, symbol: symbol || 'BTC' });
    if (initial.ok) run(initial.params);
    return () => abortRef.current?.abort?.();
  }, [symbol, run]);

  const onSubmit = (e) => {
    e.preventDefault();
    if (!check.ok || loading) return;
    run(check.params);
  };

  const id = (name) => `${uid}-${name}`;
  const field = (key, label, props = {}, hint = '') => (
    <Field $invalid={Boolean(check.errors[key])}>
      <label htmlFor={id(key)}>{label}</label>
      <input
        id={id(key)}
        value={form[key]}
        onChange={set(key)}
        aria-invalid={check.errors[key] ? 'true' : 'false'}
        aria-describedby={check.errors[key] ? id(`${key}-err`) : undefined}
        autoComplete="off"
        {...props}
      />
      {check.errors[key]
        ? <span className="err" id={id(`${key}-err`)}>{check.errors[key]}</span>
        : hint && <span className="hint">{hint}</span>}
    </Field>
  );
  const select = (key, label, options) => (
    <Field $invalid={Boolean(check.errors[key])}>
      <label htmlFor={id(key)}>{label}</label>
      <select
        id={id(key)}
        value={form[key]}
        onChange={set(key)}
        aria-invalid={check.errors[key] ? 'true' : 'false'}
      >
        {options.map((o) => (
          <option key={o.value ?? o} value={o.value ?? o}>{o.label ?? o}</option>
        ))}
      </select>
      {check.errors[key] && <span className="err">{check.errors[key]}</span>}
    </Field>
  );

  const curve = data?.equity_curve || [];
  const splitPoint = curve.find((p) => p.segment === 'test');
  const live = data?.feed === 'LIVE';
  const strategy = data?.strategy;
  const gridAllowed = form.strategy !== 'buy_hold';

  return (
    <Card aria-label="VectorBT strategy backtest panel">
      <Head>
        <div>
          <h2>Backtest · VectorBT</h2>
          <div className="note">
            Rejilla de parámetros · selección en entrenamiento · métricas fuera de muestra · vs buy &amp; hold · solo papel
          </div>
        </div>
        {data?.feed && <Badge $live={live}>{live ? 'LIVE' : 'DELAYED'}</Badge>}
      </Head>

      <Form onSubmit={onSubmit} noValidate aria-label="VectorBT parameters">
        {field('symbol', 'Símbolo')}
        {select('strategy', 'Estrategia', VBT_STRATEGIES.map((s) => ({ value: s.id, label: s.label })))}
        {select('period', 'Periodo', VBT_PERIODS)}
        {select('interval', 'Intervalo', VBT_INTERVALS)}
        {field('fees', 'Comisión %/lado', { inputMode: 'decimal' }, '0 a 1')}
        {field('trainPct', 'Entrenamiento %', { inputMode: 'decimal' }, '50 a 90')}

        {gridAllowed && (
          <Field>
            <span className="lbl" id={id('grid-label')}>Modo</span>
            <Check>
              <input
                type="checkbox"
                checked={Boolean(form.gridMode)}
                onChange={set('gridMode')}
                aria-labelledby={id('grid-label')}
              />
              Probar rejilla
            </Check>
          </Field>
        )}

        {form.strategy === 'sma_cross' && !form.gridMode && (
          <>
            {field('fast', 'SMA rápida', { inputMode: 'numeric' }, '2 a 250')}
            {field('slow', 'SMA lenta', { inputMode: 'numeric' }, '2 a 250, mayor que la rápida')}
          </>
        )}
        {form.strategy === 'sma_cross' && form.gridMode && (
          <>
            {field('fastGrid', 'SMA rápida (rejilla)', {}, 'Ej. 5,10,20')}
            {field('slowGrid', 'SMA lenta (rejilla)', {}, 'Ej. 30,100,200')}
          </>
        )}
        {form.strategy === 'rsi_reversion' && !form.gridMode && (
          <>
            {field('rsiWindow', 'Ventana RSI', { inputMode: 'numeric' }, '2 a 250')}
            {field('rsiLower', 'RSI inferior', { inputMode: 'decimal' }, '1 a 99')}
            {field('rsiUpper', 'RSI superior', { inputMode: 'decimal' }, '1 a 99')}
          </>
        )}
        {form.strategy === 'rsi_reversion' && form.gridMode && (
          <>
            {field('rsiWindowGrid', 'Ventana RSI (rejilla)', {}, 'Ej. 7,14,21')}
            {field('rsiLowerGrid', 'RSI inferior (rejilla)', {}, 'Ej. 20,30')}
            {field('rsiUpperGrid', 'RSI superior (rejilla)', {}, 'Ej. 70,80')}
          </>
        )}
        <Run type="submit" disabled={!check.ok || loading}>
          <Play aria-hidden="true" /> {loading ? 'Calculando…' : 'Ejecutar'}
        </Run>
      </Form>
      {check.errors.grid && <Err role="alert">{check.errors.grid}</Err>}
      {form.gridMode && gridAllowed && check.ok && (
        <Foot>{check.combos} combinaciones válidas (máximo 200).</Foot>
      )}

      <div aria-live="polite">
        {loading && <Foot>Ejecutando backtest VectorBT…</Foot>}
      </div>
      {error && <Err role="alert">{error}</Err>}
      {data && !data.available && <Foot>{data.message || 'Historial insuficiente.'}</Foot>}

      {data?.available && data.selected && (
        <>
          <Foot>
            {data.symbol} · {comboLabel(strategy, data.selected.params)}
            {data.grid?.mode ? ` · elegida entre ${data.grid.combos} combinaciones por Sharpe de entrenamiento` : ''}
            {` · ${data.bars_closed} velas cerradas · entrenamiento ${data.split.train_bars} / prueba ${data.split.test_bars}`}
            {` · comisión ${data.fees_pct}% por lado`}
          </Foot>
          <MetricRows data={data} />

          {curve.length > 1 && (
            <>
              <ChartBox role="img" aria-label="Curva de capital de la estrategia y buy and hold">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={curve} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(161,164,176,0.12)" />
                    <XAxis dataKey="i" hide />
                    <YAxis
                      domain={['auto', 'auto']}
                      tick={{ fontSize: 10, fill: '#A1A4B0' }}
                      stroke="#2A2E39"
                      width={42}
                      tickFormatter={(v) => Number(v).toFixed(2)}
                    />
                    <Tooltip
                      contentStyle={{ background: '#1E222D', border: '1px solid #2A2E39', fontSize: 11 }}
                      labelStyle={{ color: '#A1A4B0' }}
                      labelFormatter={(i) => {
                        const p = curve.find((c) => c.i === i);
                        return p ? `${p.t.slice(0, 10)} · ${p.segment === 'train' ? 'entrenamiento' : 'fuera de muestra'}` : i;
                      }}
                      formatter={(v, name) => [Number(v).toFixed(4), name]}
                    />
                    <Legend wrapperStyle={{ fontSize: 10 }} />
                    <ReferenceLine y={1} stroke="#A1A4B0" strokeDasharray="3 3" />
                    {splitPoint && (
                      <ReferenceLine
                        x={splitPoint.i}
                        stroke="#F0B90B"
                        strokeDasharray="4 3"
                        label={{ value: 'Inicio prueba', fill: '#F0B90B', fontSize: 9, position: 'insideTopRight' }}
                      />
                    )}
                    <Area
                      type="monotone"
                      dataKey="equity"
                      name="Estrategia (neto)"
                      stroke="#2962FF"
                      fill="#2962FF"
                      fillOpacity={0.12}
                      strokeWidth={2}
                      isAnimationActive={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="buy_hold"
                      name="Buy & hold"
                      stroke="#B0B3BE"
                      strokeWidth={1.75}
                      dot={false}
                      isAnimationActive={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </ChartBox>
              <DdBox role="img" aria-label="Drawdown de la estrategia">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={curve} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(161,164,176,0.12)" />
                    <XAxis dataKey="i" hide />
                    <YAxis
                      domain={['auto', 0]}
                      tick={{ fontSize: 10, fill: '#A1A4B0' }}
                      stroke="#2A2E39"
                      width={42}
                      tickFormatter={(v) => `${(Number(v) * 100).toFixed(0)}%`}
                    />
                    <Tooltip
                      contentStyle={{ background: '#1E222D', border: '1px solid #2A2E39', fontSize: 11 }}
                      formatter={(v) => [formatPct(v), 'Drawdown']}
                      labelFormatter={() => ''}
                    />
                    <Area
                      type="monotone"
                      dataKey="drawdown"
                      name="Drawdown"
                      stroke="#EF5350"
                      fill="#EF5350"
                      fillOpacity={0.18}
                      strokeWidth={1.5}
                      isAnimationActive={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </DdBox>
            </>
          )}

          {data.grid?.results?.length > 1 && (
            <TableWrap>
              <Table aria-label="Grid results">
                <thead>
                  <tr>
                    <th>Combinación</th>
                    <th className="num">Sharpe entren.</th>
                    <th className="num">Retorno entren.</th>
                    <th className="num">Sharpe fuera de muestra</th>
                    <th className="num">Retorno fuera de muestra</th>
                    <th className="num">Max DD fuera de muestra</th>
                    <th className="num">Trades prueba</th>
                  </tr>
                </thead>
                <tbody>
                  {data.grid.results.slice(0, 20).map((row) => {
                    const label = comboLabel(strategy, row.params);
                    const isSel = label === comboLabel(strategy, data.selected.params);
                    return (
                      <tr key={label} className={isSel ? 'sel' : undefined}>
                        <td>{label}{isSel ? ' ★' : ''}</td>
                        <td className="num">{formatNum(row.train.sharpe)}</td>
                        <td className={toneClass(row.train.total_return)}>{formatPct(row.train.total_return)}</td>
                        <td className="num">{formatNum(row.test.sharpe)}</td>
                        <td className={toneClass(row.test.total_return)}>{formatPct(row.test.total_return)}</td>
                        <td className="num down">{formatPct(row.test.max_drawdown)}</td>
                        <td className="num">{row.test.trades}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            </TableWrap>
          )}

          <Foot>
            {data.execution} La línea amarilla marca el inicio del tramo fuera de muestra.
            Resultados descriptivos sobre datos históricos; no garantizan resultados futuros.
          </Foot>
        </>
      )}
    </Card>
  );
}
