import { useEffect, useMemo, useRef, useState } from "react";
import { CrosshairMode, LineStyle, createChart } from "lightweight-charts";
import { createDrawing, deleteDrawing, getDrawings } from "../api/tradingviewApi.js";
import { useRegion } from "../context/RegionContext.jsx";
import TradingViewWidget from "./TradingViewWidget.jsx";

const VIEW_PRESETS = [
  { label: "30", count: 30 },
  { label: "60", count: 60 },
  { label: "120", count: 120 },
  { label: "All", count: null }
];

function normalizeCandles(candles) {
  const byTime = new Map();
  for (const candle of candles) {
    const time = Math.floor(new Date(candle.openTime).getTime() / 1000);
    if (!Number.isFinite(time)) continue;
    byTime.set(time, {
      time,
      open: Number(candle.open),
      high: Number(candle.high),
      low: Number(candle.low),
      close: Number(candle.close),
      volume: Number(candle.volume || 0)
    });
  }
  return Array.from(byTime.values()).sort((a, b) => a.time - b.time);
}

function computeEmaSeries(data, period) {
  if (data.length < period) return [];
  const multiplier = 2 / (period + 1);
  let ema = data.slice(0, period).reduce((sum, item) => sum + item.close, 0) / period;
  const result = [{ time: data[period - 1].time, value: Number(ema.toFixed(6)) }];

  for (let i = period; i < data.length; i += 1) {
    ema = (data[i].close - ema) * multiplier + ema;
    result.push({ time: data[i].time, value: Number(ema.toFixed(6)) });
  }
  return result;
}

function computeBollingerSeries(data, period = 20, stdMult = 2) {
  const upper = [];
  const lower = [];
  if (data.length < period) return { upper, lower };

  for (let i = period - 1; i < data.length; i += 1) {
    const slice = data.slice(i - period + 1, i + 1);
    const mean = slice.reduce((sum, item) => sum + item.close, 0) / period;
    const variance = slice.reduce((sum, item) => sum + (item.close - mean) ** 2, 0) / period;
    const std = Math.sqrt(variance);
    upper.push({ time: data[i].time, value: Number((mean + std * stdMult).toFixed(6)) });
    lower.push({ time: data[i].time, value: Number((mean - std * stdMult).toFixed(6)) });
  }
  return { upper, lower };
}

function formatPrice(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "-";
  const num = Number(value);
  if (Math.abs(num) >= 1000) return num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (Math.abs(num) >= 1) return num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  return num.toFixed(6);
}

function formatVolume(value) {
  const num = Number(value || 0);
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(2)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(2)}K`;
  return num.toFixed(2);
}

function CandleChart({ candles, symbol = "BTCUSDT", interval = "1m", signal = null }) {
  const { region, formatRegionTime } = useRegion();
  const containerRef = useRef(null);
  const chartRef = useRef(null);
  const mainSeriesRef = useRef(null);
  const volumeSeriesRef = useRef(null);
  const ema20SeriesRef = useRef(null);
  const ema50SeriesRef = useRef(null);
  const ema200SeriesRef = useRef(null);
  const bbUpperSeriesRef = useRef(null);
  const bbLowerSeriesRef = useRef(null);
  const signalLinesRef = useRef([]);
  const drawingLinesRef = useRef([]);
  const candleMapRef = useRef(new Map());
  const initializedViewKeyRef = useRef("");

  const [engine, setEngine] = useState("live-db"); // "live-db" | "tradingview"
  const [chartType, setChartType] = useState("candles"); // "candles" | "area" | "line"
  const [isMaximized, setIsMaximized] = useState(false);
  const [visibleCount, setVisibleCount] = useState(60);
  const [showEma, setShowEma] = useState(true);
  const [showBollinger, setShowBollinger] = useState(false);
  const [showVolume, setShowVolume] = useState(true);
  const [showSignalLevels, setShowSignalLevels] = useState(true);
  const [hoveredCandle, setHoveredCandle] = useState(null);

  const [drawings, setDrawings] = useState([]);
  const [drawForm, setDrawForm] = useState({ price: "", label: "Support / Resistance", color: "#f59e0b" });
  const [showDrawPanel, setShowDrawPanel] = useState(false);
  const [drawError, setDrawError] = useState("");

  const normalizedData = useMemo(() => normalizeCandles(candles), [candles]);
  const latestCandle = normalizedData.length ? normalizedData[normalizedData.length - 1] : null;
  const activeCandle = hoveredCandle || latestCandle;

  // Load saved drawings from PostgreSQL for active symbol + interval
  useEffect(() => {
    getDrawings(symbol, interval)
      .then(setDrawings)
      .catch(() => setDrawings([]));
  }, [symbol, interval]);

  // Esc exits maximized fullscreen view
  useEffect(() => {
    if (!isMaximized) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") setIsMaximized(false);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isMaximized]);

  // Create chart instance when in live-db mode or chartType changes
  useEffect(() => {
    if (engine !== "live-db" || !containerRef.current) return undefined;

    const chart = createChart(containerRef.current, {
      width: containerRef.current.clientWidth || 800,
      height: containerRef.current.clientHeight || 600,
      layout: {
        background: { color: "#0c1118" },
        textColor: "#d8e2ef",
        fontSize: 12
      },
      grid: {
        vertLines: { color: "rgba(48, 60, 78, 0.45)" },
        horzLines: { color: "rgba(48, 60, 78, 0.45)" }
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: "rgba(147, 197, 253, 0.55)",
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: "#2563eb"
        },
        horzLine: {
          color: "rgba(147, 197, 253, 0.55)",
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: "#2563eb"
        }
      },
      rightPriceScale: {
        borderColor: "#2c394b",
        autoScale: true,
        scaleMargins: { top: 0.08, bottom: 0.22 }
      },
      timeScale: {
        borderColor: "#2c394b",
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 8,
        barSpacing: 14,
        minBarSpacing: 4
      }
    });

    let mainSeries;
    if (chartType === "area") {
      mainSeries = chart.addAreaSeries({
        lineColor: "#38bdf8",
        topColor: "rgba(56, 189, 248, 0.35)",
        bottomColor: "rgba(56, 189, 248, 0.02)",
        lineWidth: 2
      });
    } else if (chartType === "line") {
      mainSeries = chart.addLineSeries({
        color: "#60a5fa",
        lineWidth: 2
      });
    } else {
      mainSeries = chart.addCandlestickSeries({
        upColor: "#22c55e",
        downColor: "#ef4444",
        borderUpColor: "#22c55e",
        borderDownColor: "#ef4444",
        wickUpColor: "#4ade80",
        wickDownColor: "#f87171",
        borderVisible: true
      });
    }

    const volumeSeries = chart.addHistogramSeries({
      priceFormat: { type: "volume" },
      priceScaleId: "",
      lastValueVisible: false,
      priceLineVisible: false
    });
    chart.priceScale("").applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });

    const ema20Series = chart.addLineSeries({ color: "#38bdf8", lineWidth: 2, priceLineVisible: false, title: "EMA 20" });
    const ema50Series = chart.addLineSeries({ color: "#f59e0b", lineWidth: 2, priceLineVisible: false, title: "EMA 50" });
    const ema200Series = chart.addLineSeries({ color: "#c084fc", lineWidth: 1, priceLineVisible: false, title: "EMA 200" });

    const bbUpperSeries = chart.addLineSeries({
      color: "rgba(148, 163, 184, 0.65)",
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      priceLineVisible: false,
      title: "BB Upper"
    });
    const bbLowerSeries = chart.addLineSeries({
      color: "rgba(148, 163, 184, 0.65)",
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      priceLineVisible: false,
      title: "BB Lower"
    });

    chart.subscribeCrosshairMove((param) => {
      if (!param || !param.time) {
        setHoveredCandle(null);
        return;
      }
      setHoveredCandle(candleMapRef.current.get(param.time) || null);
    });

    chartRef.current = chart;
    mainSeriesRef.current = mainSeries;
    volumeSeriesRef.current = volumeSeries;
    ema20SeriesRef.current = ema20Series;
    ema50SeriesRef.current = ema50Series;
    ema200SeriesRef.current = ema200Series;
    bbUpperSeriesRef.current = bbUpperSeries;
    bbLowerSeriesRef.current = bbLowerSeries;
    initializedViewKeyRef.current = "";

    const resizeChart = () => {
      if (!containerRef.current || !chartRef.current) return;
      const { clientWidth, clientHeight } = containerRef.current;
      if (clientWidth > 0 && clientHeight > 0) {
        chartRef.current.applyOptions({ width: clientWidth, height: clientHeight });
      }
    };

    resizeChart();
    const observer = new ResizeObserver(resizeChart);
    observer.observe(containerRef.current);
    window.addEventListener("resize", resizeChart);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", resizeChart);
      chart.remove();
      chartRef.current = null;
      mainSeriesRef.current = null;
      volumeSeriesRef.current = null;
      ema20SeriesRef.current = null;
      ema50SeriesRef.current = null;
      ema200SeriesRef.current = null;
      bbUpperSeriesRef.current = null;
      bbLowerSeriesRef.current = null;
      signalLinesRef.current = [];
      drawingLinesRef.current = [];
    };
  }, [engine, chartType]);

  // Re-measure when maximizing
  useEffect(() => {
    if (engine !== "live-db") return undefined;
    const id = requestAnimationFrame(() => {
      if (!containerRef.current || !chartRef.current) return;
      chartRef.current.applyOptions({
        width: containerRef.current.clientWidth,
        height: containerRef.current.clientHeight
      });
    });
    return () => cancelAnimationFrame(id);
  }, [isMaximized, engine]);

  function applyVisibleWindow(count, totalLength) {
    const timeScale = chartRef.current?.timeScale();
    if (!timeScale || !totalLength) return;

    if (!count || count >= totalLength) {
      timeScale.fitContent();
      return;
    }

    timeScale.setVisibleLogicalRange({
      from: Math.max(0, totalLength - count),
      to: totalLength + 6
    });
  }

  // Feed live DB candles & indicators
  useEffect(() => {
    if (engine !== "live-db" || !mainSeriesRef.current || normalizedData.length === 0) return;

    const map = new Map();
    for (const item of normalizedData) map.set(item.time, item);
    candleMapRef.current = map;

    if (chartType === "candles") {
      mainSeriesRef.current.setData(
        normalizedData.map(({ time, open, high, low, close }) => ({ time, open, high, low, close }))
      );
    } else {
      mainSeriesRef.current.setData(
        normalizedData.map(({ time, close }) => ({ time, value: close }))
      );
    }

    volumeSeriesRef.current?.setData(
      normalizedData.map((c) => ({
        time: c.time,
        value: c.volume,
        color: c.close >= c.open ? "rgba(34, 197, 94, 0.38)" : "rgba(239, 68, 68, 0.38)"
      }))
    );

    ema20SeriesRef.current?.setData(computeEmaSeries(normalizedData, 20));
    ema50SeriesRef.current?.setData(computeEmaSeries(normalizedData, 50));
    ema200SeriesRef.current?.setData(computeEmaSeries(normalizedData, 200));

    const bb = computeBollingerSeries(normalizedData, 20, 2);
    bbUpperSeriesRef.current?.setData(bb.upper);
    bbLowerSeriesRef.current?.setData(bb.lower);

    const viewKey = `${symbol}:${interval}:${chartType}`;
    if (initializedViewKeyRef.current !== viewKey) {
      initializedViewKeyRef.current = viewKey;
      applyVisibleWindow(visibleCount, normalizedData.length);
    }
  }, [normalizedData, symbol, interval, visibleCount, engine, chartType]);

  // Toggle indicator overlays
  useEffect(() => {
    ema20SeriesRef.current?.applyOptions({ visible: showEma });
    ema50SeriesRef.current?.applyOptions({ visible: showEma });
    ema200SeriesRef.current?.applyOptions({ visible: showEma });
  }, [showEma, engine, chartType]);

  useEffect(() => {
    bbUpperSeriesRef.current?.applyOptions({ visible: showBollinger });
    bbLowerSeriesRef.current?.applyOptions({ visible: showBollinger });
  }, [showBollinger, engine, chartType]);

  useEffect(() => {
    volumeSeriesRef.current?.applyOptions({ visible: showVolume });
    chartRef.current?.priceScale("right").applyOptions({
      scaleMargins: { top: 0.08, bottom: showVolume ? 0.22 : 0.08 }
    });
  }, [showVolume, engine, chartType]);

  // Signal price lines (Entry / SL / TP)
  useEffect(() => {
    const series = mainSeriesRef.current;
    if (engine !== "live-db" || !series) return;

    signalLinesRef.current.forEach((line) => {
      try {
        series.removePriceLine(line);
      } catch {
        // ignore
      }
    });
    signalLinesRef.current = [];

    const signalSymbol = signal?.symbol?.name || signal?.symbol;
    if (!showSignalLevels || !signal || signal.type === "HOLD" || (signalSymbol && signalSymbol !== symbol)) {
      return;
    }

    const lines = [];
    if (signal.entryPrice) {
      lines.push(
        series.createPriceLine({
          price: Number(signal.entryPrice),
          color: "#60a5fa",
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: `ENTRY (${signal.type})`
        })
      );
    }
    if (signal.stopLoss) {
      lines.push(
        series.createPriceLine({
          price: Number(signal.stopLoss),
          color: "#ef4444",
          lineWidth: 2,
          lineStyle: LineStyle.Dotted,
          axisLabelVisible: true,
          title: "STOP LOSS"
        })
      );
    }
    if (signal.takeProfit) {
      lines.push(
        series.createPriceLine({
          price: Number(signal.takeProfit),
          color: "#22c55e",
          lineWidth: 2,
          lineStyle: LineStyle.Dotted,
          axisLabelVisible: true,
          title: "TAKE PROFIT"
        })
      );
    }

    signalLinesRef.current = lines;
  }, [signal, symbol, showSignalLevels, engine, chartType]);

  // Saved DB Drawing Tools (Horizontal Support/Resistance lines)
  useEffect(() => {
    const series = mainSeriesRef.current;
    if (engine !== "live-db" || !series) return;

    drawingLinesRef.current.forEach((line) => {
      try {
        series.removePriceLine(line);
      } catch {
        // ignore
      }
    });
    drawingLinesRef.current = [];

    drawingLinesRef.current = drawings.map((item) =>
      series.createPriceLine({
        price: Number(item.price),
        color: item.color || "#f59e0b",
        lineWidth: 2,
        lineStyle: LineStyle.Solid,
        axisLabelVisible: true,
        title: item.label || "LEVEL"
      })
    );
  }, [drawings, engine, chartType]);

  async function handleSaveDrawing(event) {
    event.preventDefault();
    setDrawError("");
    try {
      const created = await createDrawing({
        symbol,
        interval,
        type: "HORIZONTAL_LINE",
        label: drawForm.label || "Support / Resistance",
        price: Number(drawForm.price || latestCandle?.close),
        color: drawForm.color
      });
      setDrawings((prev) => [...prev, created]);
      setDrawForm((prev) => ({ ...prev, price: "" }));
    } catch (err) {
      setDrawError(err.response?.data?.message || err.message);
    }
  }

  async function handleDeleteDrawing(id) {
    try {
      await deleteDrawing(id);
      setDrawings((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setDrawError(err.response?.data?.message || err.message);
    }
  }

  function handlePresetSelect(count) {
    setVisibleCount(count);
    applyVisibleWindow(count, normalizedData.length);
  }

  function handleZoom(factor) {
    const timeScale = chartRef.current?.timeScale();
    if (!timeScale) return;
    const range = timeScale.getVisibleLogicalRange();
    if (!range) return;

    const currentSpan = Math.max(10, range.to - range.from);
    const nextSpan = Math.min(Math.max(15, currentSpan * factor), Math.max(normalizedData.length + 10, 60));
    const center = (range.from + range.to) / 2;
    timeScale.setVisibleLogicalRange({
      from: center - nextSpan / 2,
      to: center + nextSpan / 2
    });
  }

  const candleDelta = activeCandle ? activeCandle.close - activeCandle.open : 0;
  const candlePercent = activeCandle && activeCandle.open ? (candleDelta / activeCandle.open) * 100 : 0;
  const isUp = candleDelta >= 0;

  return (
    <section className={`panel chart-panel ${isMaximized ? "chart-maximized" : ""}`}>
      <div className="chart-toolbar">
        <div className="chart-title-group">
          <p className="label">
            Live Chart · {engine === "live-db" ? "CandleMind Live History" : "TradingView Interactive"}
          </p>
          <div className="chart-heading-row">
            <h2>
              {symbol} · {interval}
            </h2>
            {activeCandle && (
              <span className={`candle-mood-badge ${isUp ? "up" : "down"}`}>
                {isUp ? "Bullish ▲" : "Bearish ▼"} {isUp ? "+" : ""}
                {candlePercent.toFixed(2)}%
              </span>
            )}
          </div>
        </div>

        <div className="chart-controls-group">
          <div className="chart-btn-group" role="group" aria-label="Chart engine">
            <button
              type="button"
              className={engine === "live-db" ? "chart-btn active" : "chart-btn"}
              onClick={() => setEngine("live-db")}
            >
              CandleMind Chart
            </button>
            <button
              type="button"
              className={engine === "tradingview" ? "chart-btn active" : "chart-btn"}
              onClick={() => setEngine("tradingview")}
            >
              TradingView Chart
            </button>
          </div>

          {engine === "live-db" && (
            <>
              <div className="chart-btn-group" role="group" aria-label="Chart type">
                {[
                  ["candles", "Candles"],
                  ["area", "Area"],
                  ["line", "Line"]
                ].map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={chartType === key ? "chart-btn active" : "chart-btn"}
                    onClick={() => setChartType(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="chart-btn-group" role="group" aria-label="Candles visible">
                {VIEW_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    className={visibleCount === preset.count ? "chart-btn active" : "chart-btn"}
                    onClick={() => handlePresetSelect(preset.count)}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="chart-btn-group" role="group" aria-label="Zoom">
                <button type="button" className="chart-btn" onClick={() => handleZoom(0.7)}>
                  Zoom +
                </button>
                <button type="button" className="chart-btn" onClick={() => handleZoom(1.4)}>
                  Zoom -
                </button>
                <button
                  type="button"
                  className="chart-btn"
                  onClick={() => chartRef.current?.timeScale().scrollToRealTime()}
                >
                  Latest
                </button>
              </div>

              <div className="chart-btn-group" role="group" aria-label="Indicators & Drawings">
                <button
                  type="button"
                  className={showEma ? "chart-btn active" : "chart-btn"}
                  onClick={() => setShowEma((v) => !v)}
                >
                  EMA 20/50/200
                </button>
                <button
                  type="button"
                  className={showBollinger ? "chart-btn active" : "chart-btn"}
                  onClick={() => setShowBollinger((v) => !v)}
                >
                  Bollinger
                </button>
                <button
                  type="button"
                  className={showVolume ? "chart-btn active" : "chart-btn"}
                  onClick={() => setShowVolume((v) => !v)}
                >
                  Volume
                </button>
                <button
                  type="button"
                  className={showSignalLevels ? "chart-btn active" : "chart-btn"}
                  onClick={() => setShowSignalLevels((v) => !v)}
                >
                  Targets (SL/TP)
                </button>
                <button
                  type="button"
                  className={showDrawPanel ? "chart-btn active" : "chart-btn"}
                  onClick={() => setShowDrawPanel((v) => !v)}
                >
                  Price Levels ({drawings.length})
                </button>
              </div>
            </>
          )}

          <button
            type="button"
            className="chart-btn maximize-btn"
            onClick={() => setIsMaximized((prev) => !prev)}
          >
            {isMaximized ? "Exit Full Screen (Esc)" : "Full Screen"}
          </button>
        </div>
      </div>

      {engine === "live-db" && showDrawPanel && (
        <div className="drawing-toolbar">
          <form className="drawing-form" onSubmit={handleSaveDrawing}>
            <input
              type="number"
              step="any"
              placeholder={latestCandle ? `Price (e.g. ${latestCandle.close.toFixed(2)})` : "Enter price level"}
              value={drawForm.price}
              onChange={(e) => setDrawForm({ ...drawForm, price: e.target.value })}
            />
            <input
              placeholder="Level label (e.g. Support Zone)"
              value={drawForm.label}
              onChange={(e) => setDrawForm({ ...drawForm, label: e.target.value })}
            />
            <select
              value={drawForm.color}
              onChange={(e) => setDrawForm({ ...drawForm, color: e.target.value })}
            >
              <option value="#f59e0b">Amber · Key Level</option>
              <option value="#22c55e">Green · Support</option>
              <option value="#ef4444">Red · Resistance</option>
              <option value="#38bdf8">Blue · Price Target</option>
            </select>
            <button type="submit" className="btn-primary">Save Level</button>
          </form>
          {drawError && <p className="error-text">{drawError}</p>}
          {drawings.length > 0 && (
            <div className="drawing-chips">
              {drawings.map((d) => (
                <span key={d.id} className="drawing-chip">
                  <i className="dot" style={{ background: d.color }} />
                  {d.label}: {formatPrice(d.price)}
                  <button type="button" aria-label={`Delete ${d.label}`} onClick={() => handleDeleteDrawing(d.id)}>
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {engine === "live-db" ? (
        <>
          <div className="ohlc-legend">
            <span>
              <strong>
                {region.flag} {region.shortName}:
              </strong>{" "}
              {activeCandle ? formatRegionTime(activeCandle.time * 1000) : "-"}
            </span>
            <span>
              <strong>Open:</strong> {formatPrice(activeCandle?.open)}
            </span>
            <span className="up-text">
              <strong>High:</strong> {formatPrice(activeCandle?.high)}
            </span>
            <span className="down-text">
              <strong>Low:</strong> {formatPrice(activeCandle?.low)}
            </span>
            <span className={isUp ? "up-text" : "down-text"}>
              <strong>Close:</strong> {formatPrice(activeCandle?.close)}
            </span>
            <span>
              <strong>Volume:</strong> {activeCandle ? formatVolume(activeCandle.volume) : "-"}
            </span>
            {showEma && (
              <span className="legend-ema">
                <i className="dot ema20" /> EMA 20
                <i className="dot ema50" /> EMA 50
                <i className="dot ema200" /> EMA 200
              </span>
            )}
            <span className="legend-hint">Scroll to zoom · Drag to pan · Hover candles for details</span>
          </div>
          <div className={`chart-container ${isMaximized ? "maximized" : ""}`} ref={containerRef} />
        </>
      ) : (
        <TradingViewWidget symbol={symbol} interval={interval} isMaximized={isMaximized} />
      )}
    </section>
  );
}

export default CandleChart;
