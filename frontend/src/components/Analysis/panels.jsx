import React, { useEffect, useMemo } from 'react';
import styled from 'styled-components';
import {
  Activity,
  AlertTriangle,
  Clock,
  Layers,
  Scan,
  ShieldAlert,
  Target,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { computeIndicatorPack, evaluateTradeSignal } from '../../utils/tradeSignals';
import {
  findSwings,
  calcCHoCH,
  calcBreakout,
  calcSupportResistance,
  calcDynamicSR,
  calcCandlestickPatterns,
  calcFVG,
  calcHarmonic,
  calcDivergence,
  calcFibonacci,
} from '../../utils/advancedIndicators';
import { evaluateConfluence } from '../../utils/confluence';
import { publishConfluence } from '../../utils/confluenceBus';
import { getMarketSession } from '../../utils/sessionClock';
import { calcVolumeProfile } from '../../utils/volumeProfile';
import { Card, CardHead, CardBody, Grid, Tile, Chip, Empty, Note, fmtPrice, fmtPct } from '../common/PageShell';

const Rows = styled.div`
  display: flex;
  flex-direction: column;
`;

const RowLine = styled.div`
  display: grid;
  grid-template-columns: ${({ $cols }) => $cols || 'minmax(0, 1fr) auto'};
  gap: 10px;
  align-items: center;
  padding: 8px 12px;
  border-bottom: 1px solid color-mix(in srgb, var(--border) 60%, transparent);
  font-size: 11.5px;

  &:last-child { border-bottom: none; }

  .k { color: var(--text-secondary); min-width: 0; }
  .v {
    font-family: var(--font-family-mono);
    font-weight: 700;
    text-align: right;
    color: ${({ $tone }) =>
      $tone === 'up' ? 'var(--buy)' : $tone === 'down' ? 'var(--sell)' : $tone === 'warn' ? 'var(--warning)' : 'var(--text)'};
  }
  .sub {
    grid-column: 1 / -1;
    font-size: 10.5px;
    color: var(--text-muted);
    line-height: 1.45;
  }
`;

const SwingTrack = styled.div`
  display: flex;
  align-items: flex-end;
  gap: 4px;
  padding: 12px;
  min-height: 88px;
`;

const SwingBar = styled.div`
  flex: 1;
  min-width: 12px;
  border-radius: 3px 3px 0 0;
  height: ${({ $h }) => Math.max(12, $h)}%;
  background: ${({ $kind }) =>
    $kind === 'HH' || $kind === 'HL'
      ? 'color-mix(in srgb, var(--buy) 65%, transparent)'
      : 'color-mix(in srgb, var(--sell) 65%, transparent)'};
  position: relative;

  span {
    position: absolute;
    top: -14px;
    left: 0;
    right: 0;
    text-align: center;
    font-size: 8.5px;
    font-weight: 800;
    font-family: var(--font-family-mono);
    color: ${({ $kind }) => ($kind === 'HH' || $kind === 'HL' ? 'var(--buy)' : 'var(--sell)')};
  }
`;

const Verdict = styled.div`
  padding: 14px;
  border-bottom: 1px solid var(--border);
  background: ${({ $tone }) =>
    $tone === 'up'
      ? 'color-mix(in srgb, var(--buy) 10%, transparent)'
      : $tone === 'down'
      ? 'color-mix(in srgb, var(--sell) 10%, transparent)'
      : 'color-mix(in srgb, var(--warning) 8%, transparent)'};

  .a {
    font-size: 26px;
    font-weight: 800;
    letter-spacing: 0.5px;
    color: ${({ $tone }) =>
      $tone === 'up' ? 'var(--buy)' : $tone === 'down' ? 'var(--sell)' : 'var(--warning)'};
  }
  .m { margin-top: 4px; font-size: 11.5px; color: var(--text-secondary); }
`;

const Bar = styled.div`
  height: 6px;
  margin-top: 8px;
  border-radius: 3px;
  background: var(--background);
  overflow: hidden;

  div {
    height: 100%;
    width: ${({ $pct }) => Math.max(0, Math.min(100, $pct))}%;
    background: ${({ $tone }) =>
      $tone === 'up' ? 'var(--buy)' : $tone === 'down' ? 'var(--sell)' : 'var(--warning)'};
    transition: width 220ms ease;
  }
`;

const Reasons = styled.ul`
  margin: 0;
  padding: 10px 12px 12px 28px;
  font-size: 11.5px;
  color: var(--text-secondary);
  line-height: 1.55;

  li { margin-bottom: 4px; }
`;

const RangeBar = styled.div`
  position: relative;
  height: 26px;
  margin: 12px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: linear-gradient(
    to right,
    color-mix(in srgb, var(--sell) 22%, transparent),
    color-mix(in srgb, var(--surface-light) 60%, transparent),
    color-mix(in srgb, var(--buy) 22%, transparent)
  );

  .mark {
    position: absolute;
    top: -3px;
    bottom: -3px;
    width: 2px;
    background: var(--primary);
    left: ${({ $pos }) => Math.max(0, Math.min(100, $pos))}%;
  }
  .lo, .hi {
    position: absolute;
    top: 6px;
    font-size: 10px;
    font-family: var(--font-family-mono);
    color: var(--text-muted);
  }
  .lo { left: 6px; }
  .hi { right: 6px; }
`;

const PatternRow = styled.div`
  display: grid;
  grid-template-columns: 18px minmax(0, 1fr) auto;
  gap: 9px;
  align-items: center;
  padding: 8px 12px;
  border-bottom: 1px solid color-mix(in srgb, var(--border) 60%, transparent);
  font-size: 11.5px;

  &:last-child { border-bottom: none; }

  .t { font-weight: 600; }
  .d { font-size: 10.5px; color: var(--text-muted); }
`;

const NotEnough = ({ what = 'velas' }) => (
  <Empty>
    <strong>Datos insuficientes</strong>
    Necesitamos más {what} en este timeframe para calcular sin inventar. Prueba otro intervalo o
    espera al siguiente refresh del feed.
  </Empty>
);

function classifySwings(candles) {
  const { highs, lows } = findSwings(candles, 3, 3);
  const pts = [...highs.map((h) => ({ ...h, side: 'H' })), ...lows.map((l) => ({ ...l, side: 'L' }))]
    .sort((a, b) => a.i - b.i)
    .slice(-8);

  let lastH = null;
  let lastL = null;
  return pts.map((p) => {
    let kind;
    if (p.side === 'H') {
      kind = lastH == null ? 'HH' : p.price > lastH ? 'HH' : 'LH';
      lastH = p.price;
    } else {
      kind = lastL == null ? 'HL' : p.price > lastL ? 'HL' : 'LL';
      lastL = p.price;
    }
    return { ...p, kind };
  });
}

export function StructurePanel({ candles }) {
  const data = useMemo(() => {
    if (candles.length < 40) return null;
    const swings = classifySwings(candles);
    const choch = calcCHoCH(candles);
    const brk = calcBreakout(candles);
    const sr = calcSupportResistance(candles);
    const dyn = calcDynamicSR(candles);
    const last = candles[candles.length - 1].y[3];

    const bullish = swings.filter((s) => s.kind === 'HH' || s.kind === 'HL').length;
    const trend =
      swings.length < 3
        ? 'Sin estructura clara'
        : bullish / swings.length >= 0.65
        ? 'Estructura alcista (HH / HL)'
        : bullish / swings.length <= 0.35
        ? 'Estructura bajista (LH / LL)'
        : 'Estructura mixta — rango';

    const prices = swings.map((s) => s.price);
    const min = Math.min(...prices, last);
    const max = Math.max(...prices, last);
    const span = max - min || 1;

    return { swings, choch, brk, sr, dyn, last, trend, min, span };
  }, [candles]);

  if (!data) return <NotEnough />;
  const { swings, choch, brk, sr, dyn, last, trend, min, span } = data;

  return (
    <Grid>
      <Card>
        <CardHead>
          <span className="h">
            <Layers /> Secuencia de swings
          </span>
          <Chip $tone={trend.includes('alcista') ? 'up' : trend.includes('bajista') ? 'down' : 'warn'}>
            {trend.includes('alcista') ? 'BULL' : trend.includes('bajista') ? 'BEAR' : 'RANGO'}
          </Chip>
        </CardHead>
        <SwingTrack>
          {swings.map((s, i) => (
            <SwingBar
              key={`${s.i}-${i}`}
              $kind={s.kind}
              $h={((s.price - min) / span) * 100}
              title={`${s.kind} · ${fmtPrice(s.price)}`}
            >
              <span>{s.kind}</span>
            </SwingBar>
          ))}
        </SwingTrack>
        <CardBody $pad="0 12px 12px">
          <Note>
            <Layers />
            {trend}. HH/HL = compradores siguen pagando más alto; LH/LL = vendedores mandan.
          </Note>
        </CardBody>
      </Card>

      <Card>
        <CardHead>
          <span className="h">
            <Target /> Cambio de carácter y ruptura
          </span>
        </CardHead>
        <Rows>
          <RowLine $tone={choch?.bias === 'bullish' ? 'up' : choch?.bias === 'bearish' ? 'down' : 'neutral'}>
            <span className="k">CHoCH</span>
            <span className="v">{choch?.bias ? choch.bias.toUpperCase() : 'NEUTRAL'}</span>
            <span className="sub">{choch?.summary || 'Estructura construyéndose.'}</span>
          </RowLine>
          <RowLine $tone={brk?.bias === 'bullish' ? 'up' : brk?.bias === 'bearish' ? 'down' : 'neutral'}>
            <span className="k">Breakout / BOS</span>
            <span className="v">{brk?.event ? 'ACTIVO' : 'NO'}</span>
            <span className="sub">{brk?.summary || 'Sin ruptura relevante en la ventana.'}</span>
          </RowLine>
          <RowLine>
            <span className="k">S/R dinámico</span>
            <span className="v">{dyn?.bias ? dyn.bias.toUpperCase() : '—'}</span>
            <span className="sub">{dyn?.summary || 'Medias sin separación clara.'}</span>
          </RowLine>
        </Rows>
      </Card>

      <Card>
        <CardHead>
          <span className="h">
            <Activity /> Zonas por número de toques
          </span>
          <Chip>{sr?.zones?.length || 0} zonas</Chip>
        </CardHead>
        <Rows>
          {(sr?.zones || []).slice(0, 6).map((z) => {
            const dist = ((z.mid - last) / last) * 100;
            return (
              <RowLine key={`${z.kind}-${z.mid}`} $tone={z.kind === 'support' ? 'up' : 'down'}>
                <span className="k">
                  {z.kind === 'support' ? 'Soporte' : 'Resistencia'} · {z.touches} toques
                </span>
                <span className="v">
                  {fmtPrice(z.mid)} <span style={{ opacity: 0.65 }}>({fmtPct(dist)})</span>
                </span>
              </RowLine>
            );
          })}
          {!sr?.zones?.length && (
            <CardBody>
              <Note>Sin clusters con suficientes toques todavía.</Note>
            </CardBody>
          )}
        </Rows>
      </Card>
    </Grid>
  );
}

export function ConfluencePanel({ candles, symbol }) {
  const data = useMemo(() => {
    if (candles.length < 40) return null;
    const pack = computeIndicatorPack(candles);
    const classic = evaluateTradeSignal(pack);
    const adv = {
      fibonacci: calcFibonacci(candles),
      breakout: calcBreakout(candles),
      choch: calcCHoCH(candles),
      fvg: calcFVG(candles),
      sr: calcSupportResistance(candles),
    };
    const conf = evaluateConfluence(adv, classic, {
      symbol,
      origin: 'analysis',
      lastPrice: candles[candles.length - 1]?.y[3],
    });
    return { pack, classic, adv, conf };
  }, [candles, symbol]);

  useEffect(() => {
    if (data?.conf?.symbol) publishConfluence(data.conf);
  }, [data]);

  if (!data) return <NotEnough />;
  const { classic, adv, conf } = data;

  const contributions = Object.values(adv)
    .filter(Boolean)
    .map((r) => ({
      label: r.label,
      score: Number(r.score) || 0,
      summary: r.summary,
    }))
    .sort((a, b) => Math.abs(b.score) - Math.abs(a.score));

  return (
    <Grid $cols="minmax(0, 1.1fr) minmax(0, 0.9fr)">
      <Card>
        <CardHead>
          <span className="h">
            <Target /> Veredicto de confluencia · {symbol}
          </span>
          <Chip $tone={conf.mixed ? 'warn' : conf.tone === 'up' ? 'up' : conf.tone === 'down' ? 'down' : 'muted'}>
            {conf.mixed ? 'CONFLICTO' : 'ALINEADO'}
          </Chip>
        </CardHead>
        <Verdict $tone={conf.tone}>
          <div className="a">{conf.action}</div>
          <div className="m">
            Score {conf.score100}/100 · convicción {conf.confidence}% · {conf.bullCount} a favor /{' '}
            {conf.bearCount} en contra
          </div>
          <Bar $pct={conf.confidence} $tone={conf.tone}>
            <div />
          </Bar>
        </Verdict>
        <Reasons>
          {(conf.reasons.length ? conf.reasons : ['Sin razones suficientes: el sistema prefiere ESPERAR.']).map(
            (r, i) => (
              <li key={i}>{r}</li>
            )
          )}
        </Reasons>
        <CardBody $pad="0 12px 12px">
          <Note>
            <AlertTriangle />
            Un solo indicador no manda. Si hay conflicto, el veredicto es SEÑALES MIXTAS — no
            forzamos una dirección. {conf.invalidation}
          </Note>
        </CardBody>
      </Card>

      <Card>
        <CardHead>
          <span className="h">
            <Activity /> Qué aporta cada bloque
          </span>
        </CardHead>
        <Rows>
          <RowLine $tone={classic.tone === 'up' ? 'up' : classic.tone === 'down' ? 'down' : 'neutral'}>
            <span className="k">Pack clásico (RSI/MACD/EMA…)</span>
            <span className="v">{classic.action}</span>
          </RowLine>
          {contributions.map((c) => (
            <RowLine key={c.label} $tone={c.score > 0 ? 'up' : c.score < 0 ? 'down' : 'neutral'}>
              <span className="k">{c.label}</span>
              <span className="v">
                {c.score > 0 ? '+' : ''}
                {c.score.toFixed(2)}
              </span>
              <span className="sub">{c.summary}</span>
            </RowLine>
          ))}
        </Rows>
      </Card>
    </Grid>
  );
}

export function VolatilityPanel({ candles, symbol }) {
  const data = useMemo(() => {
    if (candles.length < 40) return null;
    const pack = computeIndicatorPack(candles);
    const closes = candles.map((c) => c.y[3]);
    const rets = [];
    for (let i = 1; i < closes.length; i++) rets.push((closes[i] - closes[i - 1]) / closes[i - 1]);
    const mean = rets.reduce((a, b) => a + b, 0) / (rets.length || 1);
    const sd = Math.sqrt(rets.reduce((a, b) => a + (b - mean) ** 2, 0) / (rets.length || 1));

    let peak = closes[0];
    let maxDD = 0;
    closes.forEach((c) => {
      if (c > peak) peak = c;
      const dd = (c - peak) / peak;
      if (dd < maxDD) maxDD = dd;
    });

    const upBars = rets.filter((r) => r > 0).length;
    const atrPct = pack?.atr?.atrPercent ?? null;
    const bandwidth = pack?.boll?.bandwidth ?? null;

    let regime = 'Normal';
    if (atrPct != null && atrPct > 3) regime = 'Alta volatilidad';
    else if (atrPct != null && atrPct < 0.8) regime = 'Compresión';
    else if (bandwidth != null && bandwidth < 2) regime = 'Compresión';

    return {
      pack,
      sdPct: sd * 100,
      maxDD: maxDD * 100,
      upRatio: rets.length ? upBars / rets.length : null,
      atrPct,
      bandwidth,
      regime,
      last: closes[closes.length - 1],
    };
  }, [candles]);

  if (!data) return <NotEnough />;
  const { pack, sdPct, maxDD, upRatio, atrPct, bandwidth, regime, last } = data;
  const stop1 = pack?.atr?.atr ? last - pack.atr.atr * 1.5 : null;
  const stop2 = pack?.atr?.atr ? last + pack.atr.atr * 1.5 : null;

  return (
    <>
      <Grid $cols="repeat(auto-fit, minmax(170px, 1fr))">
        <Tile
          label="Régimen"
          value={regime}
          tone={regime === 'Alta volatilidad' ? 'warn' : regime === 'Compresión' ? 'neutral' : 'up'}
          hint="Derivado de ATR% y ancho de Bollinger"
        />
        <Tile
          label="ATR %"
          value={atrPct != null ? `${atrPct.toFixed(2)}%` : '—'}
          tone={atrPct != null && atrPct > 3 ? 'warn' : 'neutral'}
          hint={pack?.atr?.atr ? `ATR ${fmtPrice(pack.atr.atr)} por vela` : 'Sin ATR'}
        />
        <Tile
          label="Vol realizada"
          value={`${sdPct.toFixed(2)}%`}
          hint="Desviación típica de retornos por vela"
        />
        <Tile
          label="Drawdown máx."
          value={`${maxDD.toFixed(2)}%`}
          tone={maxDD < -8 ? 'down' : 'neutral'}
          hint="Peor caída desde máximo en la ventana"
        />
        <Tile
          label="Velas al alza"
          value={upRatio == null ? '—' : `${Math.round(upRatio * 100)}%`}
          tone={upRatio != null && upRatio > 0.55 ? 'up' : upRatio != null && upRatio < 0.45 ? 'down' : 'neutral'}
          hint="Proporción de cierres positivos"
        />
        <Tile
          label="Ancho Bollinger"
          value={bandwidth != null ? `${bandwidth.toFixed(2)}%` : '—'}
          hint="Estrecho = compresión antes de expansión"
        />
      </Grid>

      <Grid>
        <Card>
          <CardHead>
            <span className="h">
              <ShieldAlert /> Stop sugerido por volatilidad
            </span>
          </CardHead>
          <Rows>
            <RowLine>
              <span className="k">Precio actual</span>
              <span className="v">{fmtPrice(last)}</span>
            </RowLine>
            <RowLine $tone="up">
              <span className="k">Stop para largo (1.5 × ATR)</span>
              <span className="v">{stop1 != null ? fmtPrice(stop1) : '—'}</span>
            </RowLine>
            <RowLine $tone="down">
              <span className="k">Stop para corto (1.5 × ATR)</span>
              <span className="v">{stop2 != null ? fmtPrice(stop2) : '—'}</span>
            </RowLine>
          </Rows>
          <CardBody $pad="0 12px 12px">
            <Note>
              <ShieldAlert />
              El stop se calcula desde la volatilidad real de {symbol}, no desde un porcentaje
              redondo. En régimen de alta volatilidad, el mismo stop en % te saca por ruido.
            </Note>
          </CardBody>
        </Card>

        <Card>
          <CardHead>
            <span className="h">
              <Activity /> Lectura de riesgo
            </span>
          </CardHead>
          <Rows>
            <RowLine $tone={pack?.volSpike?.spike ? 'warn' : 'neutral'}>
              <span className="k">Spike de volumen</span>
              <span className="v">{pack?.volSpike ? `×${pack.volSpike.ratio.toFixed(2)}` : '—'}</span>
              <span className="sub">
                {pack?.volSpike?.spike
                  ? 'Volumen anómalo: los movimientos con volumen tienden a continuar.'
                  : 'Volumen dentro de su media — sin evento.'}
              </span>
            </RowLine>
            <RowLine $tone={pack?.trend?.direction === 'bullish' ? 'up' : pack?.trend?.direction === 'bearish' ? 'down' : 'neutral'}>
              <span className="k">Fuerza de tendencia</span>
              <span className="v">{pack?.trend?.strength || '—'}</span>
              <span className="sub">
                Separación de medias {pack?.trend?.separationPct != null ? `${pack.trend.separationPct.toFixed(2)}%` : '—'}
              </span>
            </RowLine>
          </Rows>
        </Card>
      </Grid>
    </>
  );
}

export function SessionPanel({ candles, symbol }) {
  const data = useMemo(() => {
    if (!candles.length) return null;
    const session = getMarketSession(symbol, candles);
    const pack = candles.length >= 30 ? computeIndicatorPack(candles) : null;
    const vp = calcVolumeProfile(candles);
    const last = candles[candles.length - 1].y[3];
    const first = candles[0].y[0];
    const hi = session.high;
    const lo = session.low;
    const pos = hi != null && lo != null && hi > lo ? ((last - lo) / (hi - lo)) * 100 : null;
    const vol = candles.reduce((a, c) => a + (c.v || 0), 0);
    return { session, pack, vp, last, first, hi, lo, pos, vol };
  }, [candles, symbol]);

  if (!data) return <NotEnough />;
  const { session, pack, vp, last, first, hi, lo, pos, vol } = data;
  const vwap = pack?.vwap?.value ?? null;

  return (
    <>
      <Grid $cols="repeat(auto-fit, minmax(170px, 1fr))">
        <Tile
          label="Sesión"
          value={session.label}
          tone={session.state === 'open' ? 'up' : 'warn'}
          hint={`Estado: ${session.state}`}
        />
        <Tile label="Apertura ventana" value={fmtPrice(first)} hint="Primer open de la serie cargada" />
        <Tile label="Máximo sesión" value={hi != null ? fmtPrice(hi) : '—'} tone="up" />
        <Tile label="Mínimo sesión" value={lo != null ? fmtPrice(lo) : '—'} tone="down" />
        <Tile
          label="VWAP"
          value={vwap != null ? fmtPrice(vwap) : '—'}
          tone={vwap != null ? (last >= vwap ? 'up' : 'down') : 'neutral'}
          hint={vwap != null ? (last >= vwap ? 'Precio sobre VWAP: compradores al mando' : 'Precio bajo VWAP: vendedores al mando') : 'Sin volumen suficiente'}
        />
        <Tile label="Volumen ventana" value={`${(vol / 1e3).toFixed(1)}K`} hint="Suma de volumen de las velas cargadas" />
      </Grid>

      <Card>
        <CardHead>
          <span className="h">
            <Clock /> Dónde cotiza dentro del rango
          </span>
          <Chip $tone={pos == null ? 'muted' : pos > 70 ? 'up' : pos < 30 ? 'down' : 'warn'}>
            {pos == null ? '—' : `${pos.toFixed(0)}% del rango`}
          </Chip>
        </CardHead>
        {pos != null ? (
          <RangeBar $pos={pos}>
            <span className="lo">{fmtPrice(lo)}</span>
            <span className="mark" />
            <span className="hi">{fmtPrice(hi)}</span>
          </RangeBar>
        ) : (
          <CardBody>
            <Note>Sin rango de sesión calculable con las velas actuales.</Note>
          </CardBody>
        )}
        <CardBody $pad="0 12px 12px">
          <Note>
            <Clock />
            En el techo del rango, la continuación necesita volumen; en el piso, el rebote necesita
            absorción. La mitad del rango es donde se pierde dinero por aburrimiento.
          </Note>
        </CardBody>
      </Card>

      <Card>
        <CardHead>
          <span className="h">
            <Activity /> Perfil de volumen (VPVR lite)
          </span>
          {vp.poc && <Chip $tone="primary">POC {fmtPrice((vp.poc.lo + vp.poc.hi) / 2)}</Chip>}
        </CardHead>
        <Rows>
          {(vp.bins || [])
            .slice()
            .sort((a, b) => b.pct - a.pct)
            .slice(0, 6)
            .map((b, i) => (
              <RowLine key={i}>
                <span className="k">
                  {fmtPrice(b.lo)} – {fmtPrice(b.hi)}
                </span>
                <span className="v">{(b.pct * 100).toFixed(1)}%</span>
              </RowLine>
            ))}
          {!vp.bins?.length && (
            <CardBody>
              <Note>Sin volumen por nivel disponible en esta serie.</Note>
            </CardBody>
          )}
        </Rows>
      </Card>
    </>
  );
}

export function PatternPanel({ candles }) {
  const data = useMemo(() => {
    if (candles.length < 40) return null;
    return {
      candle: calcCandlestickPatterns(candles),
      fvg: calcFVG(candles),
      brk: calcBreakout(candles),
      harmonic: calcHarmonic(candles),
      div: calcDivergence(candles),
      fib: calcFibonacci(candles),
    };
  }, [candles]);

  if (!data) return <NotEnough />;
  const { candle, fvg, brk, harmonic, div, fib } = data;

  const found = [
    {
      id: 'candle',
      on: Boolean(candle?.markers?.length),
      tone: candle?.bias,
      title: candle?.markers?.length ? `${candle.markers[candle.markers.length - 1].name}` : 'Sin patrón de vela',
      detail: candle?.summary,
    },
    {
      id: 'fvg',
      on: Boolean(fvg?.gaps?.length),
      tone: fvg?.bias,
      title: fvg?.gaps?.length ? `${fvg.gaps.length} fair value gap(s) abiertos` : 'Sin FVG abierto',
      detail: fvg?.summary,
    },
    {
      id: 'brk',
      on: Boolean(brk?.event),
      tone: brk?.bias,
      title: brk?.event ? 'Breakout / retest activo' : 'Sin breakout',
      detail: brk?.summary,
    },
    {
      id: 'harmonic',
      on: Boolean(harmonic?.pattern),
      tone: harmonic?.bias,
      title: harmonic?.pattern ? `Armónico: ${harmonic.pattern}` : 'Sin armónico limpio',
      detail: harmonic?.summary,
    },
    {
      id: 'div',
      on: div?.bias !== 'neutral',
      tone: div?.bias,
      title: div?.bias !== 'neutral' ? `Divergencia ${div.bias}` : 'Sin divergencia',
      detail: div?.summary,
    },
    {
      id: 'fib',
      on: Boolean(fib?.nearLevel),
      tone: fib?.bias,
      title: fib?.nearLevel ? `Cerca de Fib ${fib.nearLevel.key}` : 'Lejos de niveles Fib',
      detail: fib?.summary,
    },
  ];

  const hits = found.filter((f) => f.on).length;

  return (
    <Grid $cols="minmax(0, 1fr)">
      <Card>
        <CardHead>
          <span className="h">
            <Scan /> Scanner de patrones
          </span>
          <Chip $tone={hits >= 3 ? 'up' : hits ? 'warn' : 'muted'}>{hits} de {found.length} activos</Chip>
        </CardHead>
        {found.map((f) => (
          <PatternRow key={f.id}>
            {f.on ? (
              f.tone === 'bearish' ? (
                <TrendingDown size={14} color="var(--sell)" />
              ) : (
                <TrendingUp size={14} color="var(--buy)" />
              )
            ) : (
              <Scan size={14} color="var(--text-muted)" />
            )}
            <div>
              <div className="t" style={{ color: f.on ? 'var(--text)' : 'var(--text-muted)' }}>
                {f.title}
              </div>
              {f.detail && <div className="d">{f.detail}</div>}
            </div>
            <Chip $tone={!f.on ? 'muted' : f.tone === 'bearish' ? 'down' : f.tone === 'bullish' ? 'up' : 'warn'}>
              {f.on ? (f.tone || 'activo').toUpperCase() : 'OFF'}
            </Chip>
          </PatternRow>
        ))}
        <CardBody $pad="10px 12px">
          <Note>
            <Scan />
            Cuantos más patrones apunten al mismo lado, más limpio el setup. Uno solo es una
            coincidencia, no una señal.
          </Note>
        </CardBody>
      </Card>
    </Grid>
  );
}
