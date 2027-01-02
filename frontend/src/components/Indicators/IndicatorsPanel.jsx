import React, { useEffect, useMemo, useState } from 'react';
import styled from 'styled-components';
import Chart from 'react-apexcharts';
import { Activity, Wifi, WifiOff, Target, Info } from 'lucide-react';
import { useLiveCandles } from '../../hooks/useLiveMarket';
import { computeIndicatorPack, evaluateTradeSignal } from '../../utils/tradeSignals';
import {
  ADVANCED_CATALOG,
  runAdvancedPack,
} from '../../utils/advancedIndicators';
import { evaluateConfluence } from '../../utils/confluence';
import { publishConfluence } from '../../utils/confluenceBus';
import { loadToggles, saveToggles, DEFAULT_ENABLED } from '../../utils/indicatorToggles';
import { GaugeSkeleton, StatusBanner } from '../common/LoadState';
import { formatDeskPrice } from '../../utils/formatPrice';

const Wrap = styled.div`
  height: 100%;
  overflow-y: auto;
  background: var(--background);
`;

const Head = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 14px;
  background: var(--surface);
  border-bottom: 1px solid var(--border);
  position: sticky;
  top: 0;
  z-index: 5;
  flex-wrap: wrap;

  h1 {
    font-size: 14px;
    font-weight: 700;
    display: flex;
    align-items: center;
    gap: 8px;
  }
`;

const SymBtn = styled.button`
  height: 24px;
  padding: 0 10px;
  border: 1px solid ${({ $active }) => ($active ? 'var(--primary)' : 'var(--border)')};
  border-radius: 3px;
  background: ${({ $active }) =>
    $active ? 'color-mix(in srgb, var(--primary) 16%, transparent)' : 'transparent'};
  color: ${({ $active }) => ($active ? 'var(--primary)' : 'var(--text-muted)')};
  font-size: 11px;
  font-weight: 600;
  font-family: var(--font-family-mono);
  cursor: pointer;
`;

const Conn = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
  color: ${({ $live }) => ($live ? 'var(--buy)' : 'var(--warning)')};
`;

const SignalHero = styled.div`
  margin: 14px;
  padding: 16px 18px;
  border-radius: 6px;
  border: 1px solid
    ${({ $tone }) =>
      $tone === 'up' ? 'var(--buy)' : $tone === 'down' ? 'var(--sell)' : $tone === 'mixed' ? 'var(--warning)' : 'var(--border)'};
  background: ${({ $tone }) =>
    $tone === 'up'
      ? 'color-mix(in srgb, var(--buy) 10%, var(--surface))'
      : $tone === 'down'
      ? 'color-mix(in srgb, var(--sell) 10%, var(--surface))'
      : 'var(--surface)'};
  display: grid;
  grid-template-columns: auto 1fr auto;
  gap: 16px;
  align-items: center;

  @media (max-width: 700px) {
    grid-template-columns: 1fr;
  }

  .action {
    font-size: 28px;
    font-weight: 800;
    letter-spacing: 1px;
    color: ${({ $tone }) =>
      $tone === 'up' ? 'var(--buy)' : $tone === 'down' ? 'var(--sell)' : $tone === 'mixed' ? 'var(--warning)' : 'var(--text)'};
  }
  .conf {
    font-size: 12px;
    color: var(--text-secondary);
    margin-top: 4px;
  }
  .reasons {
    font-size: 11px;
    color: var(--text-secondary);
    line-height: 1.45;
    margin: 0;
    padding-left: 16px;
  }
  .votes {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-family: var(--font-family-mono);
    font-size: 11px;
    text-align: right;
  }
`;

const SectionLabel = styled.div`
  padding: 4px 14px 8px;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.6px;
  text-transform: uppercase;
  color: var(--text-muted);
`;

const ToggleBar = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 0 14px 12px;
`;

const Toggle = styled.button`
  height: 26px;
  padding: 0 10px;
  border-radius: 3px;
  border: 1px solid ${({ $on, $bias }) =>
    !$on
      ? 'var(--border)'
      : $bias === 'bullish'
      ? 'var(--buy)'
      : $bias === 'bearish'
      ? 'var(--sell)'
      : 'var(--primary)'};
  background: ${({ $on }) =>
    $on ? 'color-mix(in srgb, var(--primary) 14%, transparent)' : 'transparent'};
  color: ${({ $on }) => ($on ? 'var(--text)' : 'var(--text-muted)')};
  font-size: 10px;
  font-weight: 700;
  cursor: pointer;
  letter-spacing: 0.2px;

  &:hover { color: var(--text); border-color: var(--primary); }
`;

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 10px;
  padding: 0 14px 14px;
`;

const Tile = styled.div`
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 6px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  min-height: ${({ $tall }) => ($tall ? '240px' : '168px')};
  cursor: default;
  transition: border-color 120ms ease;

  &:hover { border-color: color-mix(in srgb, var(--primary) 40%, var(--border)); }
`;

const TileHead = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 12px;
  background: var(--panel-header);
  border-bottom: 1px solid var(--border);
  .t {
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.4px;
    color: var(--text-secondary);
  }
  .exp {
    font-size: 9px;
    color: var(--warning);
    font-weight: 700;
    letter-spacing: 0.4px;
  }
`;

const State = styled.span`
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
  padding: 2px 8px;
  border-radius: 2px;
  color: ${({ $tone }) =>
    $tone === 'up' || $tone === 'bullish'
      ? 'var(--buy)'
      : $tone === 'down' || $tone === 'bearish'
      ? 'var(--sell)'
      : 'var(--warning)'};
  border: 1px solid currentColor;
`;

const TileBody = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 12px;
  gap: 8px;
  min-height: 0;
`;

const BigVal = styled.div`
  text-align: center;
  .v {
    font-size: 22px;
    font-weight: 700;
    font-family: var(--font-family-mono);
    color: ${({ $tone }) =>
      $tone === 'up' || $tone === 'bullish'
        ? 'var(--buy)'
        : $tone === 'down' || $tone === 'bearish'
        ? 'var(--sell)'
        : 'var(--text)'};
  }
  .k {
    font-size: 10px;
    color: var(--text-muted);
    margin-top: 4px;
    line-height: 1.4;
  }
`;

const Tip = styled.div`
  display: flex;
  gap: 6px;
  align-items: flex-start;
  font-size: 10px;
  color: var(--text-secondary);
  line-height: 1.4;
  svg { flex-shrink: 0; margin-top: 1px; color: var(--primary); }
`;

const RenkoRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 2px;
  justify-content: center;
  .b {
    width: 10px;
    height: 18px;
    border-radius: 1px;
  }
`;

const SYMBOLS = ['BTCUSD', 'ETHUSD', 'SOLUSD', 'XAUUSD', 'EURUSD'];

const toneOf = (state) =>
  state === 'bullish' || state === 'oversold' || state === 'increasing' || state === 'up'
    ? 'up'
    : state === 'bearish' || state === 'overbought' || state === 'decreasing' || state === 'down'
    ? 'down'
    : 'neutral';

export default function IndicatorsPanel({ initialSymbol = 'BTCUSD' }) {
  const [symbol, setSymbol] = useState(initialSymbol || 'BTCUSD');
  const [enabled, setEnabled] = useState(() => loadToggles());
  const { candles, status, error, retry } = useLiveCandles(symbol, '5m', 120);

  useEffect(() => {
    if (initialSymbol) setSymbol(initialSymbol);
  }, [initialSymbol]);

  useEffect(() => {
    const sync = (e) => setEnabled(e.detail || loadToggles());
    window.addEventListener('qt:toggles-changed', sync);
    return () => window.removeEventListener('qt:toggles-changed', sync);
  }, []);

  const toggle = (id) => {
    setEnabled((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      saveToggles(next);
      return next;
    });
  };

  const pack = useMemo(() => computeIndicatorPack(candles), [candles]);
  const classic = useMemo(
    () =>
      evaluateTradeSignal(pack, {
        changePct24h: candles.length
          ? ((candles[candles.length - 1].y[3] - candles[0].y[0]) / candles[0].y[0]) * 100
          : undefined,
      }),
    [pack, candles]
  );

  const advanced = useMemo(
    () => (candles.length ? runAdvancedPack(candles, enabled) : {}),
    [candles, enabled]
  );

  const confluence = useMemo(
    () =>
      evaluateConfluence(advanced, classic, {
        symbol: initialSymbol,
        origin: 'analysis',
      }),
    [advanced, classic, initialSymbol]
  );

  useEffect(() => {
    if (confluence?.symbol && !confluence.insufficient) publishConfluence(confluence);
  }, [confluence]);

  const ha = advanced.heikin_ashi || (enabled.includes('heikin_ashi') ? null : null);
  const renko = advanced.renko;

  const radial = (value, color, label) => ({
    options: {
      chart: { type: 'radialBar', background: 'transparent', sparkline: { enabled: true } },
      plotOptions: {
        radialBar: {
          hollow: { size: '58%' },
          track: { background: '#1E222D' },
          dataLabels: {
            name: { show: true, fontSize: '10px', color: '#A1A4B0', offsetY: 18 },
            value: {
              show: true,
              fontSize: '24px',
              fontWeight: 700,
              color: '#D1D4DC',
              fontFamily: 'IBM Plex Mono, monospace',
              offsetY: -12,
              formatter: (v) => (Number.isFinite(v) ? v.toFixed(0) : '—'),
            },
          },
        },
      },
      fill: { colors: [color] },
      labels: [label],
    },
    series: [Number.isFinite(value) ? value : 0],
  });

  const live = status === 'live';
  const connecting = !pack && (status === 'connecting' || status === 'reconnecting');

  return (
    <Wrap>
      <Head>
        <h1>
          <Activity size={16} color="var(--primary)" />
          Indicators · {symbol}
        </h1>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          {SYMBOLS.map((s) => (
            <SymBtn key={s} $active={symbol === s} onClick={() => setSymbol(s)}>
              {s}
            </SymBtn>
          ))}
          <Conn $live={live}>
            {live ? <Wifi size={12} /> : <WifiOff size={12} />}{' '}
            {live ? 'Live 5m' : status === 'delayed' ? 'Delayed' : status === 'connecting' ? 'Connecting…' : status}
          </Conn>
        </div>
      </Head>

      {(status === 'error' || status === 'reconnecting' || status === 'delayed') && (
        <StatusBanner
          tone={status === 'error' ? 'error' : 'warn'}
          message={error || (status === 'delayed' ? 'Velas DELAYED. No es el tape LIVE de Binance.' : 'Reconnecting indicators…')}
          onRetry={status === 'error' ? retry : undefined}
        />
      )}

      {connecting ? (
        <GaugeSkeleton />
      ) : !pack ? (
        <StatusBanner tone="error" message="Insufficient series" onRetry={retry} />
      ) : (
        <>
          <SignalHero $tone={confluence.tone} title="Confluencia, no 12 indicadores contradictorios">
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Target size={18} />
                <span className="action">{confluence.action}</span>
              </div>
              <div className="conf">
                {confluence.mixed
                  ? 'Mixed confluence — do not force entry'
                  : `Confluence ${confluence.confidence}% · score ${confluence.score.toFixed(1)}`}
              </div>
            </div>
            <ul className="reasons">
              {(confluence.reasons.length ? confluence.reasons : classic.reasons).slice(0, 5).map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
            <div className="votes">
              <span style={{ color: 'var(--buy)' }}>BULL {confluence.bullCount}</span>
              <span style={{ color: 'var(--sell)' }}>BEAR {confluence.bearCount}</span>
            </div>
          </SignalHero>

          <SectionLabel>Advanced pack · toggle overlays (syncs to Market chart)</SectionLabel>
          <ToggleBar>
            {ADVANCED_CATALOG.map((item) => {
              const on = enabled.includes(item.id);
              const bias = advanced[item.id]?.bias;
              return (
                <Toggle
                  key={item.id}
                  type="button"
                  $on={on}
                  $bias={bias}
                  onClick={() => toggle(item.id)}
                  title={item.title}
                >
                  {item.title}
                </Toggle>
              );
            })}
            <Toggle
              type="button"
              $on={false}
              onClick={() => {
                saveToggles(DEFAULT_ENABLED);
                setEnabled(DEFAULT_ENABLED);
              }}
            >
              Reset
            </Toggle>
          </ToggleBar>

          <Grid>
            {ADVANCED_CATALOG.filter((c) => enabled.includes(c.id)).map((item) => {
              const r = advanced[item.id];
              if (!r) return null;
              return (
                <Tile key={item.id} $tall={item.id === 'renko' || item.id === 'heikin_ashi'} title={r.tip}>
                  <TileHead>
                    <span className="t">{r.label}</span>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      {r.experimental && <span className="exp">EXPERIMENTAL</span>}
                      <State $tone={r.bias}>{r.bias}</State>
                    </div>
                  </TileHead>
                  <TileBody>
                    <BigVal $tone={r.bias}>
                      <div className="v" style={{ fontSize: item.id === 'fibonacci' ? 16 : 18 }}>
                        {item.id === 'fibonacci' && r.nearLevel
                          ? `Fib ${r.nearLevel.key}`
                          : item.id === 'breakout'
                          ? r.event || r.pattern
                          : item.id === 'moon'
                          ? r.name
                          : r.summary}
                      </div>
                      <div className="k">{r.summary}</div>
                    </BigVal>

                    {item.id === 'renko' && renko?.bricks?.length > 0 && (
                      <RenkoRow>
                        {renko.bricks.slice(-32).map((b, i) => (
                          <div
                            key={i}
                            className="b"
                            style={{ background: b.dir > 0 ? 'var(--buy)' : 'var(--sell)' }}
                          />
                        ))}
                      </RenkoRow>
                    )}

                    {item.id === 'heikin_ashi' && ha?.series?.length > 0 && (
                      <div style={{ height: 120 }}>
                        <Chart
                          type="candlestick"
                          height={120}
                          width="100%"
                          series={[{ data: ha.series.slice(-40).map((b) => ({ x: b.x, y: b.y })) }]}
                          options={{
                            chart: { background: 'transparent', toolbar: { show: false }, animations: { enabled: false } },
                            theme: { mode: 'dark' },
                            grid: { show: false },
                            xaxis: { labels: { show: false }, axisBorder: { show: false }, axisTicks: { show: false } },
                            yaxis: { labels: { show: false } },
                            plotOptions: {
                              candlestick: {
                                colors: { upward: '#26A69A', downward: '#EF5350' },
                              },
                            },
                          }}
                        />
                      </div>
                    )}

                    {item.id === 'fibonacci' && r.facts && (
                      <Tip>
                        <Info size={12} />
                        <span>{r.facts.slice(0, 2).join(' · ')}</span>
                      </Tip>
                    )}

                    {r.tip && item.id !== 'fibonacci' && (
                      <Tip>
                        <Info size={12} />
                        <span>{r.tip}</span>
                      </Tip>
                    )}

                    {r.fakeout && (
                      <Tip>
                        <Info size={12} />
                        <span style={{ color: 'var(--warning)' }}>Fakeout warning — wait for volume confirmation</span>
                      </Tip>
                    )}

                    {r.model && (
                      <div style={{ fontSize: 9, color: 'var(--text-muted)', fontFamily: 'var(--font-family-mono)' }}>
                        Model: {r.model}
                      </div>
                    )}
                  </TileBody>
                </Tile>
              );
            })}
          </Grid>

          <SectionLabel>Classic oscillators</SectionLabel>
          <Grid>
            <Tile>
              <TileHead>
                <span className="t">RSI 14</span>
                <State $tone={toneOf(pack.rsi.status)}>{pack.rsi.status}</State>
              </TileHead>
              <TileBody>
                <Chart
                  {...radial(
                    pack.rsi.value,
                    pack.rsi.value > 70 ? '#EF5350' : pack.rsi.value < 30 ? '#26A69A' : '#2962FF',
                    'RSI'
                  )}
                  type="radialBar"
                  height={160}
                  width="100%"
                />
              </TileBody>
            </Tile>
            <Tile>
              <TileHead>
                <span className="t">MACD</span>
                <State $tone={toneOf(pack.macd.trend)}>{pack.macd.trend}</State>
              </TileHead>
              <TileBody>
                <BigVal $tone={toneOf(pack.macd.trend)}>
                  <div className="v">{formatDeskPrice(pack.macd.histogram)}</div>
                  <div className="k">histogram</div>
                </BigVal>
              </TileBody>
            </Tile>
            <Tile>
              <TileHead>
                <span className="t">EMA 9 / 21</span>
                <State $tone={pack.ema9 > pack.ema21 ? 'up' : 'down'}>
                  {pack.ema9 > pack.ema21 ? 'bullish' : 'bearish'}
                </State>
              </TileHead>
              <TileBody>
                <BigVal $tone={pack.ema9 > pack.ema21 ? 'up' : 'down'}>
                  <div className="v" style={{ fontSize: 16 }}>
                    {formatDeskPrice(pack.ema9)} / {formatDeskPrice(pack.ema21)}
                  </div>
                  <div className="k">cross</div>
                </BigVal>
              </TileBody>
            </Tile>
            <Tile>
              <TileHead>
                <span className="t">Stochastic %K</span>
                <State $tone={toneOf(pack.stoch.momentum)}>{pack.stoch.momentum}</State>
              </TileHead>
              <TileBody>
                <Chart
                  {...radial(
                    pack.stoch.k,
                    pack.stoch.k > 80 ? '#EF5350' : pack.stoch.k < 20 ? '#26A69A' : '#FF9800',
                    'STOCH'
                  )}
                  type="radialBar"
                  height={160}
                  width="100%"
                />
              </TileBody>
            </Tile>
          </Grid>
        </>
      )}
    </Wrap>
  );
}
