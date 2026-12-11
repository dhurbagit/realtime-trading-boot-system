import { useEffect, useId, useRef } from "react";
import { useRegion } from "../context/RegionContext.jsx";

const TV_INTERVAL_MAP = {
  "1m": "1",
  "5m": "5",
  "15m": "15",
  "1h": "60",
  "4h": "240"
};

function TradingViewWidget({ symbol = "BTCUSDT", interval = "1m", isMaximized = false }) {
  const { region } = useRegion();
  const containerRef = useRef(null);
  const rawId = useId();
  const containerId = `tv-chart-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    container.innerHTML = "";
    const tvExchange = region.code === "US" ? "BINANCEUS" : "BINANCE";
    const tvSymbol = `${tvExchange}:${String(symbol).toUpperCase()}`;
    const tvInterval = TV_INTERVAL_MAP[interval] || "1";

    const widgetDiv = document.createElement("div");
    widgetDiv.id = containerId;
    widgetDiv.style.width = "100%";
    widgetDiv.style.height = "100%";
    container.appendChild(widgetDiv);

    const initWidget = () => {
      if (!window.TradingView || !document.getElementById(containerId)) return;
      new window.TradingView.widget({
        autosize: true,
        symbol: tvSymbol,
        interval: tvInterval,
        timezone: region.timezone || "Etc/UTC",
        theme: "dark",
        style: "1",
        locale: "en",
        enable_publishing: false,
        allow_symbol_change: true,
        withdateranges: true,
        hide_side_toolbar: false,
        details: true,
        calendar: false,
        studies: ["STD;EMA", "STD;RSI", "STD;MACD"],
        container_id: containerId
      });
    };

    if (window.TradingView) {
      initWidget();
      return () => {
        container.innerHTML = "";
      };
    }

    const existingScript = document.getElementById("tradingview-tv-js");
    if (existingScript) {
      existingScript.addEventListener("load", initWidget);
      return () => {
        existingScript.removeEventListener("load", initWidget);
        container.innerHTML = "";
      };
    }

    const script = document.createElement("script");
    script.id = "tradingview-tv-js";
    script.src = "https://s3.tradingview.com/tv.js";
    script.async = true;
    script.onload = initWidget;
    document.head.appendChild(script);

    return () => {
      container.innerHTML = "";
    };
  }, [symbol, interval, region.code, region.timezone, containerId]);

  return (
    <div
      ref={containerRef}
      className={`tv-widget-container ${isMaximized ? "maximized" : ""}`}
    />
  );
}

export default TradingViewWidget;
