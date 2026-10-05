import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import styled from 'styled-components';
import { createChart, ColorType, CrosshairMode, LineStyle } from 'lightweight-charts';
import {
  Minus,
  Plus,
  Maximize2,
  Minimize2,
  RotateCcw,
  ChevronsRight,
} from 'lucide-react';
import {
  BAR_SPACING,
  DEFAULT_VISIBLE,
  RIGHT_OFFSET,
  RANGE_PRESETS,
  clampSpacing,
  mapCandles,
  barsForPreset,
} from '../../utils/chartView';
import {
  chartLocalizationTimeFormatter,
  chartTickMarkFormatter,
  formatChartCrosshairTime,
} from '../../utils/localTime';


const Wrap = styled.div`
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 0;
  background: var(--background);
`;

const Host = styled.div`
  width: 100%;
  height: 100%;
  min-height: 220px;
`;

const Hud = styled.div`
  position: absolute;
  top: 8px;
  left: 10px;
  z-index: 4;
  display: flex;
  flex-direction: column;
  gap: 2px;
  pointer-events: none;
  font-family: var(--font-family-mono);
  text-shadow: 0 1px 2px var(--background);

  .ohlc {
    font-size: 11px;
    color: var(--text);
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: min(520px, 70vw);
  }
  .ohlc span { color: var(--text-muted); font-weight: 500; margin-right: 4px; }
  .chg { font-size: 11px; font-weight: 700; white-space: nowrap; }
  .hint { font-size: 10px; color: var(--text-muted); }
`;

const Tools = styled.div`
  position: absolute;
  top: 8px;
  right: 58px;
  z-index: 5;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 4px;
  width: 132px;
  pointer-events: auto;
`;

const ToolRow = styled.div`
  display: flex;
  gap: 3px;
  justify-content: flex-end;
`;

const IconBtn = styled.button`
  height: 24px;
  min-width: 24px;
  padding: 0 6px;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--surface) 88%, transparent);
  color: var(--text-secondary);
  border-radius: 3px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  font-weight: 700;
  font-family: var(--font-family-mono);

  svg { width: 12px; height: 12px; }
  &:hover { color: var(--text); border-color: var(--primary); }
  &:disabled { opacity: 0.4; cursor: default; }
`;

const Slider = styled.input`
  width: 100%;
  height: 18px;
  accent-color: var(--primary);
  cursor: pointer;
`;

const Presets = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 2px;
  justify-content: flex-end;
`;

const Preset = styled.button`
  height: 18px;
  padding: 0 5px;
  border: 1px solid ${({ $on }) => ($on ? 'var(--primary)' : 'var(--border)')};
  background: ${({ $on }) => ($on ? 'color-mix(in srgb, var(--primary) 16%, transparent)' : 'transparent')};
  color: ${({ $on }) => ($on ? 'var(--primary)' : 'var(--text-muted)')};
  font-size: 9px;
  font-weight: 700;
  border-radius: 2px;
  cursor: pointer;
`;

function applyVisible(chart, total, count) {
  if (!chart || !total) return;
  const n = Math.min(total, Math.max(8, count));
  const to = total - 1 + RIGHT_OFFSET;
  const from = Math.max(-RIGHT_OFFSET, to - n - RIGHT_OFFSET);
  try {
    chart.timeScale().setVisibleLogicalRange({ from, to });
  } catch {
    /* range not ready */
  }
}

export default function TraderChart({
  candles = [],
  dataKey = '',
  priceLines = [],
  markers = [],
  indicatorSeries = null,
  showEma = true,
  showBollinger = true,
  interval = '1m',
  onNeedOlder,
  focus = false,
  onToggleFocus,
}) {
  const hostRef = useRef(null);
  const chartRef = useRef(null);
  const candleRef = useRef(null);
  const volRef = useRef(null);
  const ema9Ref = useRef(null);
  const ema21Ref = useRef(null);
  const bbUpperRef = useRef(null);
  const bbMidRef = useRef(null);
  const bbLowerRef = useRef(null);
  const linesRef = useRef([]);
  const firstTimeRef = useRef(null);
  const lastLenRef = useRef(0);
  const olderTimer = useRef(null);
  const keyRef = useRef(dataKey);
  const needOlderRef = useRef(onNeedOlder);
  needOlderRef.current = onNeedOlder;

  const [spacing, setSpacing] = useState(BAR_SPACING.default);
  const [preset, setPreset] = useState(null);
  const [hover, setHover] = useState(null);

  const mapped = useMemo(() => mapCandles(candles), [candles]);

  const readSpacing = useCallback(() => {
    const chart = chartRef.current;
    if (!chart) return BAR_SPACING.default;
    return clampSpacing(chart.timeScale().options().barSpacing);
  }, []);

  const setBarSpacing = useCallback((next) => {
    const chart = chartRef.current;
    if (!chart) return;
    const v = clampSpacing(next);
    chart.timeScale().applyOptions({ barSpacing: v, minBarSpacing: BAR_SPACING.min });
    setSpacing(v);
  }, []);

  const zoomBy = useCallback((factor) => {
    setBarSpacing(readSpacing() * factor);
  }, [readSpacing, setBarSpacing]);

  const goLive = useCallback(() => {
    const chart = chartRef.current;
    if (!chart) return;
    try {
      chart.timeScale().scrollToRealTime();
    } catch {
      applyVisible(chart, mapped.ohlc.length, DEFAULT_VISIBLE);
    }
  }, [mapped.ohlc.length]);

  const resetView = useCallback(() => {
    setPreset(null);
    setBarSpacing(BAR_SPACING.default);
    applyVisible(chartRef.current, mapped.ohlc.length, DEFAULT_VISIBLE);
    goLive();
  }, [mapped.ohlc.length, setBarSpacing, goLive]);

  const applyPreset = useCallback(
    (key) => {
      setPreset(key);
      const n = barsForPreset(key, interval, mapped.ohlc.length);
      const spanRatio = n / Math.max(1, mapped.ohlc.length);
      const next = clampSpacing(BAR_SPACING.default * (spanRatio > 0.8 ? 0.7 : spanRatio < 0.2 ? 1.6 : 1));
      setBarSpacing(next);
      applyVisible(chartRef.current, mapped.ohlc.length, n);
    },
    [interval, mapped.ohlc.length, setBarSpacing]
  );

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return undefined;

    const chart = createChart(el, {
      width: el.clientWidth,
      height: el.clientHeight,
      layout: {
        background: { type: ColorType.Solid, color: '#131722' },
        textColor: '#A1A4B0',
        fontFamily: "Inter, 'JetBrains Mono', sans-serif",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: '#1E222D' },
        horzLines: { color: '#1E222D' },
      },
      rightPriceScale: {
        borderColor: '#2A2E39',
        scaleMargins: { top: 0.06, bottom: 0.22 },
      },
      localization: {
        locale: 'es-MX',
        timeFormatter: chartLocalizationTimeFormatter,
      },
      timeScale: {
        borderColor: '#2A2E39',
        timeVisible: interval !== '1d',
        secondsVisible: false,
        barSpacing: BAR_SPACING.default,
        minBarSpacing: BAR_SPACING.min,
        rightOffset: RIGHT_OFFSET,
        shiftVisibleRangeOnNewBar: true,
        tickMarkFormatter: chartTickMarkFormatter,
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: 'rgba(41,98,255,0.45)', width: 1, style: LineStyle.Dashed, labelBackgroundColor: '#2962FF' },
        horzLine: { color: 'rgba(41,98,255,0.45)', width: 1, style: LineStyle.Dashed, labelBackgroundColor: '#2962FF' },
      },
      handleScroll: {
        mouseWheel: false,
        pressedMouseMove: true,
        horzTouchDrag: true,
        vertTouchDrag: false,
      },
      handleScale: {
        axisPressedMouseMove: true,
        mouseWheel: true,
        pinch: true,
      },
    });

    const candlesSeries = chart.addCandlestickSeries({
      upColor: '#26A69A',
      downColor: '#EF5350',
      borderVisible: false,
      wickUpColor: '#26A69A',
      wickDownColor: '#EF5350',
      lastValueVisible: true,
      priceLineVisible: true,
      priceLineColor: '#2962FF',
      priceLineWidth: 1,
    });

    const volumeSeries = chart.addHistogramSeries({
      priceFormat: { type: 'volume' },
      priceScaleId: 'vol',
      lastValueVisible: false,
      priceLineVisible: false,
    });
    chart.priceScale('vol').applyOptions({
      scaleMargins: { top: 0.8, bottom: 0 },
      drawTicks: false,
    });

    const mkLine = (color, width = 1, style = LineStyle.Solid) =>
      chart.addLineSeries({
        color,
        lineWidth: width,
        lineStyle: style,
        lastValueVisible: false,
        priceLineVisible: false,
        crosshairMarkerVisible: false,
      });

    const ema9 = mkLine('#2962FF', 2);
    const ema21 = mkLine('#FF9800', 2);
    const bbUpper = mkLine('rgba(120,123,134,0.85)', 1, LineStyle.Dashed);
    const bbMid = mkLine('rgba(120,123,134,0.55)', 1, LineStyle.Dotted);
    const bbLower = mkLine('rgba(120,123,134,0.85)', 1, LineStyle.Dashed);

    chartRef.current = chart;
    candleRef.current = candlesSeries;
    volRef.current = volumeSeries;
    ema9Ref.current = ema9;
    ema21Ref.current = ema21;
    bbUpperRef.current = bbUpper;
    bbMidRef.current = bbMid;
    bbLowerRef.current = bbLower;

    const onCross = (param) => {
      if (!param?.time || !param.seriesData) {
        setHover(null);
        return;
      }
      const bar = param.seriesData.get(candlesSeries);
      if (!bar) {
        setHover(null);
        return;
      }
      const chg = bar.open ? ((bar.close - bar.open) / bar.open) * 100 : 0;
      const next = { ...bar, chg, time: param.time };
      setHover((prev) => (prev && prev.time === next.time && prev.close === next.close ? prev : next));
    };
    chart.subscribeCrosshairMove(onCross);

    const onRange = (range) => {
      const s = readSpacing();
      setSpacing((prev) => (Math.abs(prev - s) > 0.4 ? s : prev));
      if (!range || range.from > 10) return;
      clearTimeout(olderTimer.current);
      olderTimer.current = setTimeout(() => needOlderRef.current?.(), 350);
    };
    chart.timeScale().subscribeVisibleLogicalRangeChange(onRange);

    const ro = new ResizeObserver(() => {
      if (!hostRef.current) return;
      chart.applyOptions({
        width: hostRef.current.clientWidth,
        height: hostRef.current.clientHeight,
      });
    });
    ro.observe(el);

    return () => {
      clearTimeout(olderTimer.current);
      ro.disconnect();
      try {
        chart.unsubscribeCrosshairMove(onCross);
        chart.remove();
      } catch {
        /* already gone */
      }
      chartRef.current = null;
      candleRef.current = null;
      volRef.current = null;
      ema9Ref.current = null;
      ema21Ref.current = null;
      bbUpperRef.current = null;
      bbMidRef.current = null;
      bbLowerRef.current = null;
      linesRef.current = [];
      firstTimeRef.current = null;
    };
    // recreate on interval so timeVisible/secondsVisible stay honest
  }, [interval, readSpacing]);

  useEffect(() => {
    const series = candleRef.current;
    const vol = volRef.current;
    const chart = chartRef.current;
    if (!series || !vol || !chart || !mapped.ohlc.length) return;

    const first = mapped.ohlc[0].time;
    const keyChanged = keyRef.current !== dataKey;
    const prepended =
      !keyChanged &&
      firstTimeRef.current != null &&
      first < firstTimeRef.current &&
      mapped.ohlc.length > lastLenRef.current;
    const added = prepended ? mapped.ohlc.length - lastLenRef.current : 0;
    const range = prepended ? chart.timeScale().getVisibleLogicalRange() : null;

    if (keyChanged || firstTimeRef.current == null) {
      series.setData(mapped.ohlc);
      vol.setData(mapped.vol);
      applyVisible(chart, mapped.ohlc.length, DEFAULT_VISIBLE);
      chart.timeScale().applyOptions({ barSpacing: BAR_SPACING.default, minBarSpacing: BAR_SPACING.min });
      setSpacing(BAR_SPACING.default);
      setPreset(null);
    } else if (prepended) {
      series.setData(mapped.ohlc);
      vol.setData(mapped.vol);
      if (range && added > 0) {
        try {
          chart.timeScale().setVisibleLogicalRange({
            from: range.from + added,
            to: range.to + added,
          });
        } catch {
          /* ignore */
        }
      }
    } else {
      const lastBar = mapped.ohlc[mapped.ohlc.length - 1];
      const lastV = mapped.vol[mapped.vol.length - 1];
      try {
        series.update(lastBar);
        if (lastV) vol.update(lastV);
      } catch {
        series.setData(mapped.ohlc);
        vol.setData(mapped.vol);
      }
    }

    keyRef.current = dataKey;
    firstTimeRef.current = first;
    lastLenRef.current = mapped.ohlc.length;
  }, [mapped, dataKey]);

  useEffect(() => {
    const series = candleRef.current;
    if (!series) return;
    linesRef.current.forEach((ln) => {
      try {
        series.removePriceLine(ln);
      } catch {
        /* noop */
      }
    });
    linesRef.current = (priceLines || [])
      .filter((l) => Number.isFinite(l.price))
      .slice(0, 5)
      .map((l) =>
        series.createPriceLine({
          price: l.price,
          color: l.color || '#2962FF',
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: l.title || '',
        })
      );
  }, [priceLines]);

  useEffect(() => {
    const series = candleRef.current;
    if (!series) return;
    try {
      series.setMarkers(markers || []);
    } catch {
      series.setMarkers([]);
    }
  }, [markers]);

  useEffect(() => {
    const pack = indicatorSeries || {};
    const apply = (ref, data, visible) => {
      const s = ref.current;
      if (!s) return;
      try {
        if (!visible || !data?.length) {
          s.setData([]);
          s.applyOptions({ visible: false });
        } else {
          s.applyOptions({ visible: true });
          s.setData(data);
        }
      } catch {
        try { s.setData([]); } catch { /* noop */ }
      }
    };
    apply(ema9Ref, pack.ema9, showEma);
    apply(ema21Ref, pack.ema21, showEma);
    apply(bbUpperRef, pack.bbUpper, showBollinger);
    apply(bbMidRef, pack.bbMid, showBollinger);
    apply(bbLowerRef, pack.bbLower, showBollinger);
  }, [indicatorSeries, showEma, showBollinger, mapped]);

  const last = mapped.ohlc[mapped.ohlc.length - 1];
  const show = hover || last;
  const chg = hover ? hover.chg : last && last.open ? ((last.close - last.open) / last.open) * 100 : 0;
  const up = chg >= 0;
  const px = (n) => (n == null ? '—' : n >= 1000 ? n.toFixed(1) : n >= 10 ? n.toFixed(2) : n.toFixed(4));

  return (
    <Wrap>
      <Host ref={hostRef} />
      <Hud>
        {show && (
          <>
            <div className="ohlc">
              <span>{formatChartCrosshairTime(show.time)}</span>
              {' · '}
              <span>O</span>{px(show.open)} <span>H</span>{px(show.high)} <span>L</span>{px(show.low)}{' '}
              <span>C</span>{px(show.close)}
            </div>
            <div className="chg" style={{ color: up ? 'var(--buy)' : 'var(--sell)' }}>
              {up ? '+' : ''}
              {Number(chg).toFixed(2)}% · drag pan · wheel zoom · snap LIVE
            </div>
            <div className="hint">
              {showEma ? 'EMA9 · EMA21' : 'EMA off'}
              {' · '}
              {showBollinger ? 'Bollinger' : 'BB off'}
              {' · '}
              Vol
            </div>
          </>
        )}
      </Hud>
      <Tools>
        <ToolRow>
          <IconBtn type="button" title="Velas más chicas" onClick={() => zoomBy(0.8)}>
            <Minus />
          </IconBtn>
          <IconBtn type="button" title="Velas más grandes" onClick={() => zoomBy(1.25)}>
            <Plus />
          </IconBtn>
          <IconBtn type="button" title="Snap to live · última vela (TradingView-grade)" onClick={goLive}>
            <ChevronsRight />
          </IconBtn>
          <IconBtn type="button" title="Reset vista" onClick={resetView}>
            <RotateCcw />
          </IconBtn>
          {onToggleFocus && (
            <IconBtn type="button" title={focus ? 'Salir de focus' : 'Focus chart'} onClick={onToggleFocus}>
              {focus ? <Minimize2 /> : <Maximize2 />}
            </IconBtn>
          )}
        </ToolRow>
        <Slider
          type="range"
          min={BAR_SPACING.min}
          max={BAR_SPACING.max}
          step="1"
          value={spacing}
          title={`Candle size / bar spacing: ${spacing.toFixed(0)}px`}
          onChange={(e) => setBarSpacing(Number(e.target.value))}
        />
        <Presets>
          {RANGE_PRESETS.map((p) => (
            <Preset key={p} type="button" $on={preset === p} onClick={() => applyPreset(p)}>
              {p}
            </Preset>
          ))}
        </Presets>
      </Tools>
    </Wrap>
  );
}
