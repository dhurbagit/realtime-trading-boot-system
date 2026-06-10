import { useEffect, useRef } from "react";
import { createChart } from "lightweight-charts";

function toChartCandle(candle) {
  return {
    time: Math.floor(new Date(candle.openTime).getTime() / 1000),
    open: Number(candle.open),
    high: Number(candle.high),
    low: Number(candle.low),
    close: Number(candle.close)
  };
}

function CandleChart({ candles, symbol = "BTCUSDT", interval = "1m" }) {
  const containerRef = useRef(null);
  const chartRef = useRef(null);
  const seriesRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current) return undefined;

    const chart = createChart(containerRef.current, {
      height: 420,
      layout: {
        background: { color: "#101418" },
        textColor: "#d8dee9"
      },
      grid: {
        vertLines: { color: "#202832" },
        horzLines: { color: "#202832" }
      },
      rightPriceScale: { borderColor: "#303a46" },
      timeScale: { borderColor: "#303a46", timeVisible: true, secondsVisible: false }
    });

    const series = chart.addCandlestickSeries({
      upColor: "#16a34a",
      downColor: "#dc2626",
      borderVisible: false,
      wickUpColor: "#16a34a",
      wickDownColor: "#dc2626"
    });

    chartRef.current = chart;
    seriesRef.current = series;

    const resize = () => {
      chart.applyOptions({ width: containerRef.current.clientWidth });
    };

    resize();
    window.addEventListener("resize", resize);

    return () => {
      window.removeEventListener("resize", resize);
      chart.remove();
    };
  }, []);

  useEffect(() => {
    if (!seriesRef.current || candles.length === 0) return;

    const chartCandles = candles.map(toChartCandle);
    seriesRef.current.setData(chartCandles);
    chartRef.current?.timeScale().fitContent();
  }, [candles]);

  return (
    <section className="panel chart-panel">
      <div className="panel-header">
        <div>
          <p className="label">Candlestick Chart</p>
          <h2>{symbol} {interval}</h2>
        </div>
      </div>
      <div className="chart-container" ref={containerRef} />
    </section>
  );
}

export default CandleChart;
