import React, { useEffect, useMemo, useState } from 'react';
import styled from 'styled-components';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  ReferenceLine,
  Legend,
} from 'recharts';
import { RefreshCw } from 'lucide-react';
import VbtBacktestPanel from './VbtBacktestPanel';
import { formatBacktestPct as pct, toneOfReturn as toneOf } from '../../utils/backtestFormat';

const API = process.env.REACT_APP_API_URL || 'http://localhost:5001/api';

const Card = styled.section`
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 12px 14px 10px;
  margin-top: 12px;
`;

const Head = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 10px;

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

const Metrics = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
  gap: 8px;
  margin-bottom: 10px;
`;

const Metric = styled.div`
  background: var(--surface-light);
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 8px 10px;

  .k {
    font-size: 9px;
    font-weight: 800;
    letter-spacing: 0.5px;
    text-transform: uppercase;
    color: var(--text-muted);
    margin-bottom: 4px;
  }
  .v {
    font-size: 15px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    color: ${({ $tone }) =>
      $tone === 'up' ? 'var(--buy)' : $tone === 'down' ? 'var(--sell)' : 'var(--text)'};
  }
`;

const ChartBox = styled.div`
  height: 180px;
  width: 100%;
  margin-top: 4px;
`;

const Foot = styled.p`
  margin: 8px 0 0;
  font-size: 10px;
  color: var(--text-muted);
  line-height: 1.35;
`;

const Ghost = styled.button`
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text-secondary);
  border-radius: 4px;
  width: 28px;
  height: 28px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  svg { width: 14px; height: 14px; }
  &:hover { color: var(--text); border-color: var(--primary); }
`;

const Err = styled.div`
  font-size: 12px;
  color: var(--sell);
  padding: 8px 0;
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
  }
  th {
    font-size: 9px;
    font-weight: 800;
    letter-spacing: 0.4px;
    text-transform: uppercase;
    color: var(--text-muted);
  }
  td.num { text-align: right; }
  td.up { color: var(--buy); font-weight: 700; }
  td.down { color: var(--sell); font-weight: 700; }
`;

function toneClass(v) {
  const n = Number(v);
  if (!Number.isFinite(n) || n === 0) return 'num';
  return n > 0 ? 'num up' : 'num down';
}

function fmtSharpe(v) {
  return v == null || !Number.isFinite(Number(v)) ? '—' : Number(v).toFixed(2);
}

export default function BacktestPanel({ symbol = 'BTCUSD' }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const q = new URLSearchParams({
        symbol,
        horizon: '1',
        cost_bps: '10',
        slippage_bps: '5',
        risk_free_rate: '0.04',
        periods_per_year: '8760',
      });
      const res = await fetch(`${API}/analysis/backtest?${q}`, {
        signal: AbortSignal.timeout?.(25000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      setData(json);
    } catch (e) {
      setError(e?.message || 'Backtest unavailable');
      setData(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol]);

  const curve = useMemo(() => data?.equity_curve || [], [data]);
  const up = Number(data?.strategy_return) >= 0;

  return (
    <>
    <Card aria-label="Signal backtest panel">
      <Head>
        <div>
          <h2>Backtest · walk-forward</h2>
          <div className="note">
            {symbol} · comisión 0.1%/lado + slippage · vs buy & hold · not validated edge
          </div>
        </div>
        <Ghost type="button" title="Refresh backtest" onClick={load} disabled={loading}>
          <RefreshCw />
        </Ghost>
      </Head>

      {loading && !data && <Foot>Running walk-forward…</Foot>}
      {error && <Err>{error}</Err>}

      {data && !data.available && (
        <Foot>{data.message || 'Historial insuficiente.'}</Foot>
      )}

      {data?.available && data.trades === 0 && (
        <Foot>{data.message || 'Sin trades en la ventana.'}</Foot>
      )}

      {data?.available && data.trades > 0 && (
        <>
          <Table aria-label="Strategy vs buy and hold">
            <thead>
              <tr>
                <th>Métrica</th>
                <th className="num">Estrategia (bruto)</th>
                <th className="num">Estrategia (neto)</th>
                <th className="num">Buy &amp; hold</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Retorno</td>
                <td className={toneClass(data.strategy_return_gross)}>
                  {pct(data.strategy_return_gross)}
                </td>
                <td className={toneClass(data.strategy_return)}>{pct(data.strategy_return)}</td>
                <td className={toneClass(data.buy_hold_return)}>{pct(data.buy_hold_return)}</td>
              </tr>
              <tr>
                <td>Max drawdown</td>
                <td className="num down">{pct(data.max_drawdown_gross)}</td>
                <td className="num down">{pct(data.max_drawdown)}</td>
                <td className="num down">{pct(data.buy_hold_max_drawdown)}</td>
              </tr>
              <tr>
                <td>Sharpe (anualizado)</td>
                <td className="num">{fmtSharpe(data.sharpe_gross)}</td>
                <td className="num">{fmtSharpe(data.sharpe)}</td>
                <td className="num">{fmtSharpe(data.buy_hold_sharpe)}</td>
              </tr>
            </tbody>
          </Table>

          <Table aria-label="Cost assumptions">
            <thead>
              <tr>
                <th>Costos</th>
                <th className="num">Valor</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Comisión / lado</td>
                <td className="num">
                  {Number(data.cost_bps ?? 10)} bps ({Number(data.commission_pct_per_side ?? 0.1)}%)
                </td>
              </tr>
              <tr>
                <td>Slippage / lado</td>
                <td className="num">{Number(data.slippage_bps ?? 5)} bps</td>
              </tr>
              <tr>
                <td>Round-trip</td>
                <td className="num">{Number(data.round_trip_cost_bps ?? 30)} bps</td>
              </tr>
              <tr>
                <td>rf · periodos/año</td>
                <td className="num">
                  {Number(data.risk_free_rate ?? 0.04)} · {Number(data.periods_per_year ?? 8760)}
                </td>
              </tr>
              <tr>
                <td>Trades · bars</td>
                <td className="num">
                  {data.trades} · {data.bars}
                </td>
              </tr>
            </tbody>
          </Table>

          <Metrics>
            <Metric $tone={toneOf(data.strategy_return)}>
              <div className="k">Neto</div>
              <div className="v">{pct(data.strategy_return)}</div>
            </Metric>
            <Metric $tone={toneOf(data.strategy_return_gross)}>
              <div className="k">Bruto</div>
              <div className="v">{pct(data.strategy_return_gross)}</div>
            </Metric>
            <Metric $tone={toneOf(data.buy_hold_return)}>
              <div className="k">Buy & hold</div>
              <div className="v">{pct(data.buy_hold_return)}</div>
            </Metric>
            <Metric $tone="down">
              <div className="k">Max DD neto</div>
              <div className="v" style={{ color: 'var(--sell)' }}>
                {pct(data.max_drawdown)}
              </div>
            </Metric>
            <Metric>
              <div className="k">Sharpe neto</div>
              <div className="v">{fmtSharpe(data.sharpe)}</div>
            </Metric>
            <Metric>
              <div className="k">Trades</div>
              <div className="v">{data.trades}</div>
            </Metric>
          </Metrics>

          {curve.length > 1 && (
            <ChartBox>
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={curve} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="btEq" x1="0" y1="0" x2="0" y2="1">
                      <stop
                        offset="0%"
                        stopColor={up ? '#26A69A' : '#EF5350'}
                        stopOpacity={0.28}
                      />
                      <stop
                        offset="100%"
                        stopColor={up ? '#26A69A' : '#EF5350'}
                        stopOpacity={0.02}
                      />
                    </linearGradient>
                  </defs>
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
                    contentStyle={{
                      background: '#1E222D',
                      border: '1px solid #2A2E39',
                      fontSize: 11,
                    }}
                    labelStyle={{ color: '#A1A4B0' }}
                    formatter={(v, name) => [Number(v).toFixed(4), name]}
                  />
                  <Legend wrapperStyle={{ fontSize: 10 }} />
                  <ReferenceLine y={1} stroke="#A1A4B0" strokeDasharray="3 3" />
                  <Area
                    type="monotone"
                    dataKey="equity"
                    name="Estrategia (neto)"
                    stroke={up ? '#26A69A' : '#EF5350'}
                    fill="url(#btEq)"
                    strokeWidth={2}
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="equity_gross"
                    name="Estrategia (bruto)"
                    stroke="#2962FF"
                    strokeWidth={1.5}
                    strokeDasharray="4 3"
                    dot={false}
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
          )}

          <Foot>{data.note}</Foot>
        </>
      )}
    </Card>
      <VbtBacktestPanel symbol={symbol} />
    </>
  );
}
