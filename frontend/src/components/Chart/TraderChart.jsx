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
  chartChrome,
  crispChartSize,
  buildStudySeries,
} from '../../utils/chartView';
import { useThemeContext } from '../../context/ThemeContext';
import {
  chartLocalizationTimeFormatter,
  chartTickMarkFormatter,
  formatChartCrosshairTime,
} from '../../utils/localTime';
import { formatDeskPrice } from '../../utils/formatPrice';


const Wrap = styled.div`
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 0;
  background: var(--background);
  display: flex;
  flex-direction: column;
`;

const PriceStage = styled.div`
  position: relative;
  flex: 1;
  min-height: 180px;
`;

const Host = styled.div`
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  touch-action: none;

  canvas {
    display: block;
  }
`;

const StudyPane = styled.div`
  position: relative;
  height: ${({ $h }) => $h || 78}px;
  flex-shrink: 0;
  border-top: 1px solid var(--border);
  background: var(--background);
`;

const StudyTag = styled.div`
  position: absolute;
  top: 4px;
  left: 8px;
  z-index: 3;
  pointer-events: none;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.2px;
  color: var(--text-secondary);
  font-family: var(--font-family-mono);

  b {
    color: var(--text);
    font-weight: 700;
  }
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

function applyChartChrome(chart, isDark) {
  const c = chartChrome(isDark);
  chart.applyOptions({
    layout: {
      background: { type: ColorType.Solid, color: c.background },
      textColor: c.text,
      fontFamily: "Inter, 'JetBrains Mono', sans-serif",
      fontSize: 11,
    },
    grid: {
      vertLines: { color: c.grid },
      horzLines: { color: c.grid },
    },
    rightPriceScale: { borderColor: c.border },
    timeScale: { borderColor: c.border },
    crosshair: {
      vertLine: { color: c.cross, labelBackgroundColor: c.label },
      horzLine: { color: c.cross, labelBackgroundColor: c.label },
    },
  });
}

function applyChartSize(chart, el) {
  if (!chart || !el) return;
  const box = crispChartSize(el.clientWidth, el.clientHeight, window.devicePixelRatio || 1);
  chart.applyOptions(box);
}

const CHART_SCROLL = {
  mouseWheel: false,
  pressedMouseMove: true,
  horzTouchDrag: true,
  vertTouchDrag: false,
};

const CHART_SCALE = {
  axisPressedMouseMove: { time: true, price: false },
  mouseWheel: true,
  pinch: true,
};

function makeStudyChart(el, isDark, { hideTime = false } = {}) {
  const chrome = chartChrome(isDark);
  const box = crispChartSize(el.clientWidth, el.clientHeight, window.devicePixelRatio || 1);
  const chart = createChart(el, {
    ...box,
    layout: {
      background: { type: ColorType.Solid, color: chrome.background },
      textColor: chrome.text,
      fontFamily: "Inter, 'JetBrains Mono', sans-serif",
      fontSize: 10,
    },
    grid: {
      vertLines: { color: chrome.grid },
      horzLines: { color: chrome.grid },
    },
    rightPriceScale: {
      borderColor: chrome.border,
      scaleMargins: { top: 0.12, bottom: 0.12 },
    },
    leftPriceScale: { visible: false },
    timeScale: {
      visible: !hideTime,
      borderColor: chrome.border,
      timeVisible: false,
      secondsVisible: false,
      barSpacing: BAR_SPACING.default,
      minBarSpacing: BAR_SPACING.min,
      rightOffset: RIGHT_OFFSET,
      shiftVisibleRangeOnNewBar: true,
    },
    crosshair: {
      mode: CrosshairMode.Normal,
      vertLine: { color: chrome.cross, width: 1, style: LineStyle.Dashed, labelBackgroundColor: chrome.label },
      horzLine: { color: chrome.cross, width: 1, style: LineStyle.Dashed, labelBackgroundColor: chrome.label },
    },
    handleScroll: CHART_SCROLL,
    handleScale: CHART_SCALE,
  });
  return chart;
}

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
  title = '',
  onNeedOlder,
  focus = false,
  onToggleFocus,
}) {
  const hostRef = useRef(null);
  const rsiHostRef = useRef(null);
  const macdHostRef = useRef(null);
  const chartRef = useRef(null);
  const rsiChartRef = useRef(null);
  const macdChartRef = useRef(null);
  const rsiSeriesRef = useRef(null);
  const macdSeriesRef = useRef(null);
  const signalSeriesRef = useRef(null);
  const histSeriesRef = useRef(null);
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
  const studyLenRef = useRef(0);
  const studyKeyRef = useRef('');
  const olderTimer = useRef(null);
  const keyRef = useRef(dataKey);
  const needOlderRef = useRef(onNeedOlder);
  needOlderRef.current = onNeedOlder;
  const { isDark } = useThemeContext();
  const isDarkRef = useRef(isDark);
  isDarkRef.current = isDark;

  const [spacing, setSpacing] = useState(BAR_SPACING.default);
  const [preset, setPreset] = useState(null);
  const [hover, setHover] = useState(null);

  const mapped = useMemo(() => mapCandles(candles), [candles]);
  const studies = useMemo(() => buildStudySeries(candles), [candles]);
  const studiesRef = useRef(studies);
  studiesRef.current = studies;

  const readSpacing = useCallback(() => {
    const chart = chartRef.current;
    if (!chart) return BAR_SPACING.default;
    return clampSpacing(chart.timeScale().options().barSpacing);
  }, []);

  const setBarSpacing = useCallback((next) => {
    const chart = chartRef.current;
    if (!chart) return;
    const v = clampSpacing(next);
    const opts = { barSpacing: v, minBarSpacing: BAR_SPACING.min, rightOffset: RIGHT_OFFSET };
    chart.timeScale().applyOptions(opts);
    rsiChartRef.current?.timeScale().applyOptions(opts);
    macdChartRef.current?.timeScale().applyOptions(opts);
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

    const chrome = chartChrome(isDarkRef.current);
    const box = crispChartSize(el.clientWidth, el.clientHeight, window.devicePixelRatio || 1);
    const chart = createChart(el, {
      ...box,
      layout: {
        background: { type: ColorType.Solid, color: chrome.background },
        textColor: chrome.text,
        fontFamily: "Inter, 'JetBrains Mono', sans-serif",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: chrome.grid },
        horzLines: { color: chrome.grid },
      },
      rightPriceScale: {
        borderColor: chrome.border,
        scaleMargins: { top: 0.06, bottom: 0.22 },
      },
      localization: {
        locale: 'es-MX',
        timeFormatter: chartLocalizationTimeFormatter,
      },
      timeScale: {
        visible: false,
        borderColor: chrome.border,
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
        vertLine: { color: chrome.cross, width: 1, style: LineStyle.Dashed, labelBackgroundColor: chrome.label },
        horzLine: { color: chrome.cross, width: 1, style: LineStyle.Dashed, labelBackgroundColor: chrome.label },
      },
      handleScroll: CHART_SCROLL,
      handleScale: CHART_SCALE,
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

    let syncing = false;
    const linkRange = (source) => {
      if (syncing || !source) return;
      const range = source.timeScale().getVisibleLogicalRange();
      if (!range) return;
      const spacing = clampSpacing(source.timeScale().options().barSpacing);
      syncing = true;
      [chart, rsiChartRef.current, macdChartRef.current].forEach((c) => {
        if (!c || c === source) return;
        try {
          c.timeScale().applyOptions({
            barSpacing: spacing,
            minBarSpacing: BAR_SPACING.min,
            rightOffset: RIGHT_OFFSET,
          });
          c.timeScale().setVisibleLogicalRange(range);
        } catch {
          /* range not ready */
        }
      });
      syncing = false;
    };

    const rsiChart = rsiHostRef.current
      ? makeStudyChart(rsiHostRef.current, isDarkRef.current, { hideTime: true })
      : null;
    const macdChart = macdHostRef.current
      ? makeStudyChart(macdHostRef.current, isDarkRef.current, { hideTime: false })
      : null;
    if (rsiChart) {
      const rsiSeries = rsiChart.addLineSeries({
        color: '#7E57C2',
        lineWidth: 2,
        priceLineVisible: false,
        lastValueVisible: true,
        crosshairMarkerVisible: false,
      });
      rsiSeries.createPriceLine({ price: 70, color: 'rgba(239,83,80,0.55)', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: '' });
      rsiSeries.createPriceLine({ price: 30, color: 'rgba(38,166,154,0.55)', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: '' });
      rsiSeriesRef.current = rsiSeries;
      rsiChartRef.current = rsiChart;
    }
    if (macdChart) {
      const histSeries = macdChart.addHistogramSeries({
        priceLineVisible: false,
        lastValueVisible: false,
        priceFormat: { type: 'price', precision: 4, minMove: 0.0001 },
      });
      const macdSeries = macdChart.addLineSeries({
        color: '#2962FF',
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      });
      const signalSeries = macdChart.addLineSeries({
        color: '#FF9800',
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      });
      macdSeries.createPriceLine({ price: 0, color: 'rgba(120,123,134,0.7)', lineWidth: 1, lineStyle: LineStyle.Solid, axisLabelVisible: false, title: '' });
      histSeriesRef.current = histSeries;
      macdSeriesRef.current = macdSeries;
      signalSeriesRef.current = signalSeries;
      macdChartRef.current = macdChart;
    }

    const onMainRange = (range) => {
      linkRange(chart);
      onRange(range);
    };
    chart.timeScale().unsubscribeVisibleLogicalRangeChange(onRange);
    chart.timeScale().subscribeVisibleLogicalRangeChange(onMainRange);
    const onStudyRange = (source) => () => linkRange(source);
    const onRsiRange = onStudyRange(rsiChart);
    const onMacdRange = onStudyRange(macdChart);
    rsiChart?.timeScale().subscribeVisibleLogicalRangeChange(onRsiRange);
    macdChart?.timeScale().subscribeVisibleLogicalRangeChange(onMacdRange);

    const resizeAll = () => {
      applyChartSize(chart, hostRef.current);
      applyChartSize(rsiChartRef.current, rsiHostRef.current);
      applyChartSize(macdChartRef.current, macdHostRef.current);
    };
    const ro = new ResizeObserver(resizeAll);
    ro.observe(el);
    if (rsiHostRef.current) ro.observe(rsiHostRef.current);
    if (macdHostRef.current) ro.observe(macdHostRef.current);
    const onDpr = resizeAll;
    const dprQuery = window.matchMedia?.(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    dprQuery?.addEventListener?.('change', onDpr);

    if (rsiSeriesRef.current && studiesRef.current) {
      try {
        rsiSeriesRef.current.setData(studiesRef.current.rsi);
        macdSeriesRef.current?.setData(studiesRef.current.macd);
        signalSeriesRef.current?.setData(studiesRef.current.signal);
        histSeriesRef.current?.setData(studiesRef.current.hist);
      } catch {
        /* empty until candles arrive */
      }
    }

    return () => {
      clearTimeout(olderTimer.current);
      ro.disconnect();
      dprQuery?.removeEventListener?.('change', onDpr);
      try {
        chart.unsubscribeCrosshairMove(onCross);
        chart.timeScale().unsubscribeVisibleLogicalRangeChange(onMainRange);
        rsiChart?.timeScale().unsubscribeVisibleLogicalRangeChange(onRsiRange);
        macdChart?.timeScale().unsubscribeVisibleLogicalRangeChange(onMacdRange);
        chart.remove();
      } catch {
        /* already gone */
      }
      try { rsiChartRef.current?.remove(); } catch { /* already gone */ }
      try { macdChartRef.current?.remove(); } catch { /* already gone */ }
      chartRef.current = null;
      rsiChartRef.current = null;
      macdChartRef.current = null;
      rsiSeriesRef.current = null;
      macdSeriesRef.current = null;
      signalSeriesRef.current = null;
      histSeriesRef.current = null;
      candleRef.current = null;
      volRef.current = null;
      ema9Ref.current = null;
      ema21Ref.current = null;
      bbUpperRef.current = null;
      bbMidRef.current = null;
      bbLowerRef.current = null;
      linesRef.current = [];
      firstTimeRef.current = null;
      studyLenRef.current = 0;
      studyKeyRef.current = '';
    };
    // recreate on interval so timeVisible/secondsVisible stay honest
  }, [interval, readSpacing]);

  useEffect(() => {
    [chartRef.current, rsiChartRef.current, macdChartRef.current].forEach((chart) => {
      if (chart) applyChartChrome(chart, isDark);
    });
    applyChartSize(chartRef.current, hostRef.current);
    applyChartSize(rsiChartRef.current, rsiHostRef.current);
    applyChartSize(macdChartRef.current, macdHostRef.current);
  }, [isDark]);

  useEffect(() => {
    const series = candleRef.current;
    const vol = volRef.current;
    const chart = chartRef.current;
    if (!series || !vol || !chart) return;
    if (!mapped.ohlc.length) {
      series.setData([]);
      vol.setData([]);
      keyRef.current = dataKey;
      firstTimeRef.current = null;
      lastLenRef.current = 0;
      return;
    }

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
    const rsi = rsiSeriesRef.current;
    if (!rsi) return;
    const nextLen = studies.rsi.length;
    const keyChanged = studyKeyRef.current !== dataKey;
    const prevLen = studyLenRef.current;
    const replace = keyChanged || prevLen === 0 || nextLen < prevLen || nextLen > prevLen + 1;
    const push = (series, points) => {
      if (!series) return;
      if (!points.length) {
        series.setData([]);
        return;
      }
      if (replace) series.setData(points);
      else {
        try {
          series.update(points[points.length - 1]);
        } catch {
          series.setData(points);
        }
      }
    };
    try {
      push(rsi, studies.rsi);
      push(macdSeriesRef.current, studies.macd);
      push(signalSeriesRef.current, studies.signal);
      push(histSeriesRef.current, studies.hist);
      if (replace) {
        const range = chartRef.current?.timeScale().getVisibleLogicalRange();
        if (range) {
          rsiChartRef.current?.timeScale().setVisibleLogicalRange(range);
          macdChartRef.current?.timeScale().setVisibleLogicalRange(range);
        }
      }
      studyKeyRef.current = dataKey;
      studyLenRef.current = nextLen;
    } catch {
      /* series not ready */
    }
  }, [studies, dataKey]);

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
      .slice(0, 8)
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
  const px = (n) => (n == null ? '—' : formatDeskPrice(n));
  const rsiNow = studies.rsi[studies.rsi.length - 1]?.value;
  const macdNow = studies.hist[studies.hist.length - 1]?.value;
  const volNow = hover ? null : mapped.vol[mapped.vol.length - 1]?.value;

  return (
    <Wrap>
      <PriceStage>
        <Host ref={hostRef} />
        <Hud>
          {show && (
            <>
              <div className="ohlc">
                {title ? <span>{title}</span> : null}
                {title ? ' · ' : ''}
                <span>{interval === '1d' ? '1D' : interval}</span>
                {' · '}
                <span>{formatChartCrosshairTime(show.time)}</span>
              </div>
              <div className="ohlc">
                <span>O</span>{px(show.open)} <span>H</span>{px(show.high)} <span>L</span>{px(show.low)}{' '}
                <span>C</span>{px(show.close)}
                {volNow != null && (
                  <>
                    {' '}<span>Vol</span>{volNow >= 1000 ? `${(volNow / 1000).toFixed(1)}k` : volNow.toFixed(2)}
                  </>
                )}
              </div>
              <div className="chg" style={{ color: up ? 'var(--buy)' : 'var(--sell)' }}>
                {up ? '+' : ''}
                {Number(chg).toFixed(2)}%
                {rsiNow != null ? ` · RSI ${interval} ${rsiNow.toFixed(1)}` : ''}
                {macdNow != null ? ` · MACD ${macdNow >= 0 ? '+' : ''}${macdNow.toFixed(3)}` : ''}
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
            <IconBtn type="button" title="Ir a la última vela" onClick={goLive}>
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
            step="0.5"
            value={spacing}
            title="Arrastra para achicar o agrandar. Rueda = zoom, arrastre = desplazar. Igual en RSI y MACD."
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
      </PriceStage>
      <StudyPane $h={72}>
        <StudyTag>
          RSI 14 <b>{rsiNow != null ? rsiNow.toFixed(1) : '—'}</b>
          <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}> · 70 / 30</span>
        </StudyTag>
        <Host ref={rsiHostRef} />
      </StudyPane>
      <StudyPane $h={88}>
        <StudyTag>
          MACD 12 26 9 <b>{macdNow != null ? `${macdNow >= 0 ? '+' : ''}${macdNow.toFixed(3)}` : '—'}</b>
        </StudyTag>
        <Host ref={macdHostRef} />
      </StudyPane>
    </Wrap>
  );
}
