import React, { useEffect, useMemo, useState } from 'react';
import styled, { keyframes } from 'styled-components';
import { Network, AlertTriangle, MessagesSquare, CandlestickChart, BarChart3, Waves as FlowIcon, BookOpen } from 'lucide-react';
import { useLiveCandles, isLiveSymbol } from '../../hooks/useLiveMarket';
import { useNeuralTree } from '../../hooks/useNeuralTree';
import { useMarketRegime } from '../../hooks/useMarketRegime';
import { useMultiTimeframe, mtfAlignment } from '../../hooks/useMultiTimeframe';
import { computeIndicatorPack, evaluateTradeSignal } from '../../utils/tradeSignals';
import { runAdvancedPack } from '../../utils/advancedIndicators';
import { evaluateConfluence } from '../../utils/confluence';
import { publishConfluence, getConfluence, subscribeConfluence } from '../../utils/confluenceBus';
import { getLinked, subscribeLink } from '../../utils/linkBus';
import { computeQuantumModel } from '../../utils/quantumModel';
import ConfluenceStrip from '../Confluence/ConfluenceStrip';
import { pinSignal } from '../../utils/chatStore';
import { linkSymbol } from '../../utils/linkBus';
import { AlertManager } from '../../utils/alerts';
import { StatusBanner, LoadingCenter } from '../common/LoadState';
import BrandLogo from '../Brand/BrandLogo';
import BacktestPanel from './BacktestPanel';
import QuantContextPanel from './QuantContextPanel';
import { formatLocalTime } from '../../utils/localTime';
import { formatDeskPrice } from '../../utils/formatPrice';

const Wrap = styled.div`
  height: 100%;
  overflow-y: auto;
  background: var(--background);
`;

const Hero = styled.div`
  padding: 10px 16px;
  border-bottom: 1px solid var(--border);
  background: var(--surface);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  min-width: 0;

  .kicker {
    font-size: 9px;
    font-weight: 800;
    letter-spacing: 0.8px;
    text-transform: uppercase;
    color: var(--primary);
    margin: 0 0 2px;
  }
  h1 {
    font-size: 15px;
    font-weight: 800;
    letter-spacing: -0.3px;
    margin: 0;
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }
  .meta {
    font-family: var(--font-family-mono);
    font-size: 11px;
    color: var(--text-secondary);
    white-space: nowrap;
  }
`;

const Grid = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(260px, 0.8fr);
  gap: 12px;
  padding: 12px 14px 20px;

  @media (max-width: 960px) {
    grid-template-columns: 1fr;
  }
`;

const Card = styled.section`
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 6px;
  overflow: hidden;
`;

const CardHead = styled.div`
  padding: 8px 12px;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.5px;
  text-transform: uppercase;
  color: var(--text-muted);
  border-bottom: 1px solid var(--border);
  background: var(--panel-header);
`;

const Verdict = styled.div`
  margin: 12px;
  padding: 16px 16px 14px;
  border-radius: 6px;
  border: 1px solid
    ${({ $tone }) =>
      $tone === 'up' ? 'var(--buy)' : $tone === 'down' ? 'var(--sell)' : $tone === 'mixed' ? 'var(--warning)' : 'var(--primary)'};
  background: color-mix(
    in srgb,
    ${({ $tone }) =>
      $tone === 'up' ? 'var(--buy)' : $tone === 'down' ? 'var(--sell)' : $tone === 'mixed' ? 'var(--warning)' : 'var(--primary)'}
      10%,
    var(--surface)
  );

  .k {
    font-size: 10px;
    letter-spacing: 1px;
    text-transform: uppercase;
    color: var(--text-muted);
    font-weight: 800;
  }
  .v {
    margin-top: 4px;
    font-size: 32px;
    font-weight: 800;
    letter-spacing: 0.8px;
    line-height: 1.1;
    color: ${({ $tone }) =>
      $tone === 'up' ? 'var(--buy)' : $tone === 'down' ? 'var(--sell)' : $tone === 'mixed' ? 'var(--warning)' : 'var(--text)'};
  }
  .sub {
    margin-top: 6px;
    font-size: 12px;
    color: var(--text-secondary);
  }
`;

const Why = styled.ol`
  margin: 0 12px 12px;
  padding: 0 0 0 22px;
  font-size: 13px;
  color: var(--text);
  line-height: 1.55;

  li { margin: 0 0 6px; }
  .h {
    margin: 0 12px 6px;
    padding: 0;
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 0.6px;
    text-transform: uppercase;
    color: var(--text-muted);
    list-style: none;
  }
`;

const WhyHead = styled.div`
  margin: 0 12px 6px;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.6px;
  text-transform: uppercase;
  color: var(--text-muted);
`;

const Inv = styled.div`
  margin: 0 12px 12px;
  padding: 10px 12px;
  border-radius: 4px;
  border: 1px solid color-mix(in srgb, var(--warning) 35%, var(--border));
  font-size: 12px;
  line-height: 1.45;
  color: var(--text-secondary);

  b { color: var(--text); }
`;

const Tech = styled.details`
  margin: 12px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--background);

  summary {
    cursor: pointer;
    padding: 8px 12px;
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 0.5px;
    text-transform: uppercase;
    color: var(--text-muted);
    list-style: none;
    &:hover { color: var(--text); }
  }
`;

const wave = keyframes`
  0% { transform: translateX(0); }
  100% { transform: translateX(-50%); }
`;

const Waves = styled.div`
  height: 36px;
  overflow: hidden;
  margin: 0 12px 10px;
  border-radius: 4px;
  background: var(--background);
  position: relative;

  svg { width: 200%; height: 36px; animation: ${wave} 9s linear infinite; opacity: 0.7; }
  @media (prefers-reduced-motion: reduce) {
    svg { animation: none; }
  }
`;

const Scenario = styled.div`
  display: grid;
  grid-template-columns: 88px 1fr 44px;
  gap: 8px;
  align-items: center;
  padding: 8px 12px;
  border-bottom: 1px solid var(--border);
  font-size: 12px;

  .bar {
    height: 6px;
    background: var(--background);
    border-radius: 3px;
    overflow: hidden;
    div {
      height: 100%;
      width: ${({ $pct }) => $pct}%;
      background: var(--primary);
    }
  }
  .pct { font-family: var(--font-family-mono); font-weight: 700; text-align: right; }
  .inv { grid-column: 1 / -1; font-size: 10px; color: var(--text-muted); }
`;

const Mini = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 10px 12px;
`;

const Chip = styled.span`
  font-size: 10px;
  font-weight: 700;
  padding: 3px 8px;
  border-radius: 3px;
  border: 1px solid var(--border);
  color: ${({ $on }) => ($on ? 'var(--primary)' : 'var(--text-muted)')};
`;

const Ent = styled.button`
  width: 100%;
  display: flex;
  justify-content: space-between;
  padding: 8px 12px;
  border: none;
  border-bottom: 1px solid var(--border);
  background: transparent;
  color: var(--text);
  cursor: pointer;
  font-size: 12px;
  font-family: var(--font-family-mono);
  &:hover { background: var(--surface-light); }
`;

const Disclaimer = styled.p`
  margin: 0 12px 12px;
  font-size: 10px;
  color: var(--text-muted);
  line-height: 1.4;
`;

const Cta = styled.button`
  margin: 0 12px 12px;
  height: 30px;
  width: calc(100% - 24px);
  border: 1px solid var(--primary);
  background: color-mix(in srgb, var(--primary) 12%, transparent);
  color: var(--primary);
  font-weight: 700;
  font-size: 11px;
  border-radius: 4px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
`;

export default function QuantDesk({
  symbol = 'BTCUSD',
  onOpenTree,
  onFocusSymbol,
  onOpenChart,
  onOpenChats,
  onOpenAnalysis,
  onOpenFlow,
  onAddToNotebook,
}) {
  const [tf, setTf] = useState(() => getLinked().interval || '15m');
  useEffect(() => subscribeLink((d) => { if (d?.interval) setTf(d.interval); }), []);
  const { candles, status, error, retry } = useLiveCandles(symbol, tf, 120);
  const { liveStats, loading } = useNeuralTree();
  const { regime } = useMarketRegime();
  const { rows: mtf } = useMultiTimeframe(symbol);
  const align = mtfAlignment(mtf);

  const pack = useMemo(() => computeIndicatorPack(candles), [candles]);
  const classic = useMemo(
    () =>
      evaluateTradeSignal(pack, {
        changePct24h: liveStats?.[symbol]?.changePct,
      }),
    [pack, liveStats, symbol]
  );
  const adv = useMemo(
    () => (candles.length ? runAdvancedPack(candles, ['fibonacci', 'breakout', 'choch', 'fvg', 'sr', 'momentum']) : {}),
    [candles]
  );
  const lastPxNum = candles.length ? candles[candles.length - 1].y[3] : undefined;
  const confluence = useMemo(
    () =>
      evaluateConfluence(adv, classic, {
        symbol,
        origin: 'quant',
        interval: tf,
        lastPrice: lastPxNum,
      }),
    [adv, classic, symbol, lastPxNum, tf]
  );

  const [busRev, setBusRev] = useState(0);
  useEffect(() => subscribeConfluence(() => setBusRev((n) => n + 1)), []);
  const shown = useMemo(() => {
    const shared = getConfluence(symbol);
    return shared?.action ? shared : confluence;
  }, [symbol, confluence, busRev]);

  useEffect(() => {
    if (confluence?.symbol && !confluence.insufficient) publishConfluence(confluence);
  }, [confluence]);
  const q = useMemo(
    () =>
      computeQuantumModel({
        candles,
        confluence,
        pack,
        regime,
        liveStats,
        symbol,
      }),
    [candles, confluence, pack, regime, liveStats, symbol]
  );

  const connecting = status === 'connecting' || status === 'reconnecting';
  const verdict = q?.verdict || q?.action || 'ESPERAR';
  const why = (q?.reasons || []).filter(Boolean).slice(0, 6);
  const lastPx = Number.isFinite(q?.last) ? formatDeskPrice(q.last) : '—';
  const updated = q?.updatedAt ? formatLocalTime(q.updatedAt) : '—';

  const sharePin = () => {
    pinSignal({
      room: 'quant',
      symbol,
      action: q.action,
      confidence: q.confidence,
      reasons: q.reasons,
      origin: 'QUANT',
    });
    AlertManager.success(`Colapso ${symbol} · ${q.action} anclado en Chats`);
    onOpenChats?.();
  };

  return (
    <Wrap>
      <Hero>
        <div>
          <div className="kicker">Analyze</div>
          <h1>
            <BrandLogo size={26} tagline={false} />
            QUANT · {symbol}
          </h1>
        </div>
        <div className="meta">
          {isLiveSymbol(symbol) ? 'LIVE' : 'DELAYED'} · last {lastPx} · {align.label} · {regime.label} · {updated}
        </div>
      </Hero>

      <ConfluenceStrip
        compact
        symbol={symbol}
        verdict={confluence}
        onAddToNotebook={onAddToNotebook}
        onOpenFlow={onOpenFlow}
        lastPrice={lastPxNum}
      />

      {(status === 'error' || status === 'reconnecting') && (
        <StatusBanner
          tone={status === 'error' ? 'error' : 'warn'}
          message={error || 'Reconnecting quantum feed…'}
          onRetry={status === 'error' ? retry : undefined}
        />
      )}

      {connecting && !candles.length ? (
        <LoadingCenter message="Collapsing wavefunction…" minH="280px" />
      ) : !candles.length ? (
        <StatusBanner
          tone="error"
          message="Sin velas para el modelo cuántico interno — reintenta el feed"
          onRetry={retry}
        />
      ) : (
        <Grid>
          <div>
            <Card>
              <CardHead>Veredicto final · {symbol}</CardHead>
              <Verdict $tone={shown.tone || q.tone}>
                <div className="k">Veredicto{shown.interval ? ` · ${shown.interval}` : ''}</div>
                <div className="v">{shown.action || verdict}</div>
                <div className="sub">
                  {shown.action === 'SEÑALES MIXTAS'
                    ? 'Señales mixtas — el motor no colapsa. Operar aquí es pelear contra el conflicto.'
                    : shown.action === 'ESPERAR'
                    ? `Sin confluencia suficiente (${shown.confidence}%). No hay lado dominante.`
                    : `Mismo veredicto del chart · ${shown.action} · score ${shown.score100}/100 · régimen ${q.regime}`}
                </div>
              </Verdict>
              <WhyHead>Por qué este veredicto</WhyHead>
              <Why>
                {((shown.reasons || why).length
                  ? shown.reasons || why
                  : ['Todavía no hay confluencia suficiente para justificar un lado.']
                ).map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </Why>
              <Mini>
                <Chip $on={Boolean(adv.fibonacci?.nearLevel?.golden)}>Fib 61.8</Chip>
                <Chip $on={Boolean(adv.fvg?.gaps?.length)}>FVG</Chip>
                <Chip $on={Boolean(adv.choch?.event)}>CHoCH</Chip>
                <Chip $on={Boolean(adv.breakout?.event)}>Breakout</Chip>
                <Chip $on={adv.momentum?.bias === 'bullish' || adv.momentum?.bias === 'bearish'}>Momentum</Chip>
                <Chip $on={Boolean(adv.sr?.score)}>S/R</Chip>
              </Mini>
              <Inv>
                <b>Invalidación:</b> {confluence.invalidation ||
                  (verdict === 'COMPRA' && q.invalidation.buy != null
                    ? `El veredicto COMPRA queda inválido con cierre < ${q.invalidation.buy.toFixed(q.invalidation.buy >= 10 ? 2 : 4)}.`
                    : verdict === 'VENTA' && q.invalidation.sell != null
                    ? `El veredicto VENTA queda inválido con cierre > ${q.invalidation.sell.toFixed(q.invalidation.sell >= 10 ? 2 : 4)}.`
                    : 'Sin last — no hay nivel de invalidación numérico.')}
              </Inv>
            </Card>

            <Card style={{ marginTop: 12 }}>
              <CardHead>Escenarios · probabilidad</CardHead>
              {q.paths.map((p) => (
                <Scenario key={p.id} $pct={p.pct}>
                  <strong>{p.label}</strong>
                  <div className="bar"><div /></div>
                  <span className="pct">{Number(p.pct).toFixed(1)}%</span>
                  <span className="inv">
                    Target {p.target != null ? p.target.toFixed(p.target > 100 ? 1 : 4) : '—'}
                  </span>
                </Scenario>
              ))}
            </Card>
          </div>

          <div>
            <Card>
              <CardHead>Entrelazamiento Neural</CardHead>
              {loading && !q.entangled.length && (
                <div style={{ padding: 12, fontSize: 11, color: 'var(--text-muted)' }}>Scanning tree heat…</div>
              )}
              {q.entangled.map((e) => (
                <Ent
                  key={e.symbol}
                  type="button"
                  onClick={() => {
                    onFocusSymbol?.(e.symbol);
                    linkSymbol(e.symbol, 'quant');
                  }}
                >
                  <span>{e.symbol}</span>
                  <span style={{ color: e.changePct >= 0 ? 'var(--buy)' : 'var(--sell)' }}>
                    {e.changePct >= 0 ? '+' : ''}
                    {Number(e.changePct || 0).toFixed(2)}%
                  </span>
                </Ent>
              ))}
              <Cta type="button" onClick={() => onOpenTree?.()}>
                <Network size={13} /> Open Neural Tree
              </Cta>
              {onOpenChart && (
                <Cta type="button" onClick={() => onOpenChart(symbol)}>
                  <CandlestickChart size={13} /> Abrir {symbol} en Chart
                </Cta>
              )}
              {onOpenAnalysis && (
                <Cta type="button" onClick={() => onOpenAnalysis(symbol)}>
                  <BarChart3 size={13} /> Analysis · confluencia
                </Cta>
              )}
              {onOpenFlow && (
                <Cta
                  type="button"
                  onClick={() => {
                    const side = q.action === 'VENTA' ? 'SELL' : q.action === 'COMPRA' ? 'BUY' : undefined;
                    onOpenFlow(symbol, side ? { side } : {});
                  }}
                >
                  <FlowIcon size={13} /> Abrir FLOW{q.action === 'COMPRA' || q.action === 'VENTA' ? ` · precarga ${q.action}` : ''}
                </Cta>
              )}
              {onAddToNotebook && (
                <Cta
                  type="button"
                  onClick={() =>
                    onAddToNotebook({
                      symbol,
                      side: q.action === 'VENTA' ? 'SELL' : q.action === 'COMPRA' ? 'BUY' : undefined,
                      setup: 'quant',
                      source: 'quant',
                      confluences: ['quant'],
                      title: `${symbol} · QUANT ${verdict}`,
                      notes: why.map((r) => `- ${r}`).join('\n'),
                    })
                  }
                >
                  <BookOpen size={13} /> Add to Notebook
                </Cta>
              )}
              <Cta type="button" onClick={sharePin}>
                <MessagesSquare size={13} /> Compartir colapso en Chats
              </Cta>
            </Card>

            <Tech>
              <summary>Detalle técnico (confluencia, paths, modelo)</summary>
              <Waves aria-hidden>
                <svg viewBox="0 0 800 36" preserveAspectRatio="none">
                  <path d="M0 18 Q50 4 100 18 T200 18 T300 18 T400 18 T500 18 T600 18 T700 18 T800 18" fill="none" stroke="#2962FF" strokeWidth="1.4" />
                  <path d="M0 22 Q40 10 80 22 T160 22 T240 22 T320 22 T400 22 T480 22 T560 22 T640 22 T720 22 T800 22" fill="none" stroke="#26A69A" strokeWidth="1" opacity="0.7" />
                  <path d="M0 26 Q60 32 120 26 T240 26 T360 26 T480 26 T600 26 T720 26 T800 26" fill="none" stroke="#EF5350" strokeWidth="1" opacity="0.55" />
                </svg>
              </Waves>
              <div style={{ padding: '0 4px 8px' }}>
                {q.scenarios.map((s) => (
                  <Scenario key={s.id} $pct={s.pct}>
                    <strong>{s.label}</strong>
                    <div className="bar"><div /></div>
                    <span className="pct">{s.pct}%</span>
                    <span className="inv">Invalida: {s.invalidate}</span>
                  </Scenario>
                ))}
              </div>
              <Disclaimer>
                <AlertTriangle size={11} style={{ verticalAlign: -2, marginRight: 4 }} />
                {q.model} · score de confluencia único. No es predicción garantizada.
              </Disclaimer>
            </Tech>
          </div>
        </Grid>
      )}

      <BacktestPanel symbol={symbol} />
      <QuantContextPanel symbol={symbol} />
    </Wrap>
  );
}
