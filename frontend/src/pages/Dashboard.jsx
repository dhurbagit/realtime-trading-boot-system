import { useEffect, useState } from "react";
import CandleChart from "../components/CandleChart.jsx";
import IndicatorPanel from "../components/IndicatorPanel.jsx";
import LiveActivityLog from "../components/LiveActivityLog.jsx";
import PaperTradePanel from "../components/PaperTradePanel.jsx";
import SignalCard from "../components/SignalCard.jsx";
import TradeActionBar from "../components/TradeActionBar.jsx";
import { getMarketBrief } from "../api/aiApi.js";
import { getHistory, getMarketOptions, testRegionFeed } from "../api/marketApi.js";
import { getSignals } from "../api/signalApi.js";
import { useBotAlerts } from "../context/BotAlertContext.jsx";
import { useRegion } from "../context/RegionContext.jsx";
import socket from "../sockets/socket.js";

function Dashboard() {
  const { region, regionCode, formatRegionTime, formatLocalMoney } = useRegion();
  const botAlerts = useBotAlerts();
  const [connected, setConnected] = useState(socket.connected);
  const [symbol, setSymbol] = useState("BTCUSDT");
  const [interval, setIntervalValue] = useState("1m");
  const [options, setOptions] = useState({ symbols: ["BTCUSDT"], intervals: ["1m"] });
  const [livePrice, setLivePrice] = useState(null);
  const [candles, setCandles] = useState([]);
  const [latestSignal, setLatestSignal] = useState(null);
  const [logs, setLogs] = useState(["Connecting to live market stream..."]);
  const [aiBrief, setAiBrief] = useState(null);
  const [briefLoading, setBriefLoading] = useState(false);
  const [briefError, setBriefError] = useState("");
  const [regionTest, setRegionTest] = useState(null);
  const [testingRegion, setTestingRegion] = useState(false);
  const [dockTab, setDockTab] = useState("trade"); // "trade" | "indicators" | "activity"
  const [clock, setClock] = useState(() => formatRegionTime(new Date()));

  const alerts = botAlerts?.history || [];

  function addLog(message) {
    setLogs((current) => [`${formatRegionTime(new Date())} · ${message}`, ...current].slice(0, 30));
  }

  useEffect(() => {
    setClock(formatRegionTime(new Date()));
    const timer = setInterval(() => setClock(formatRegionTime(new Date())), 1000);
    return () => clearInterval(timer);
  }, [region.timezone]);

  useEffect(() => {
    getMarketOptions().then(setOptions).catch(() => null);
  }, []);

  useEffect(() => {
    let active = true;

    async function loadHistoryAndSubscribe() {
      setCandles([]);
      setLatestSignal(null);
      setLivePrice(null);
      setAiBrief(null);
      setBriefError("");
      setRegionTest(null);

      try {
        const [history, storedSignals] = await Promise.all([
          getHistory({ symbol, interval, limit: 500, region: regionCode }).catch(() => []),
          getSignals().catch(() => [])
        ]);

        if (active) {
          setCandles(history);
          if (history.length) {
            setLivePrice(history[history.length - 1].close);
            addLog(`Loaded ${history.length} live candles for ${symbol} (${interval}) via ${region.shortName}`);
          }
          const matchedSignal =
            storedSignals.find((s) => s.symbol?.name === symbol && s.interval === interval) ||
            storedSignals.find((s) => s.symbol?.name === symbol) ||
            storedSignals[0] ||
            null;
          if (matchedSignal) {
            setLatestSignal(matchedSignal);
          }
        }
      } catch (error) {
        addLog(`Could not load recent chart history: ${error.response?.data?.message || error.message}`);
      }

      socket.emit("subscribe:symbol", { symbol, interval, region: regionCode });
    }

    loadHistoryAndSubscribe();

    return () => {
      active = false;
      socket.emit("unsubscribe:symbol", { symbol, interval });
    };
  }, [symbol, interval, regionCode]);

  useEffect(() => {
    function onConnect() {
      setConnected(true);
      socket.emit("subscribe:symbol", { symbol, interval, region: regionCode });
      addLog(`Live price stream connected (${region.shortName})`);
    }

    function onDisconnect() {
      setConnected(false);
      botAlerts?.pushLocalAlert({
        action: "WARNING",
        symbol,
        message: "Live market stream disconnected — trying to reconnect..."
      });
      addLog("Live price stream disconnected");
    }

    function onPrice(data) {
      if (data.symbol === symbol && data.interval === interval) setLivePrice(data.price);
    }

    function onCandle(candle) {
      if (candle.symbol !== symbol || candle.interval !== interval) return;
      setCandles((current) => {
        const existingIndex = current.findIndex((item) => item.openTime === candle.openTime);
        if (existingIndex >= 0) {
          const next = [...current];
          next[existingIndex] = candle;
          return next.slice(-500);
        }
        return [...current, candle].slice(-500);
      });
    }

    function onSignal(signal) {
      setLatestSignal(signal);
      addLog(`New ${signal.type} signal for ${signal.symbol || symbol} (${signal.interval || interval})`);
    }

    function onStatus(status) {
      addLog(status.message);
    }

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("market:price", onPrice);
    socket.on("market:candle", onCandle);
    socket.on("signal:new", onSignal);
    socket.on("bot:status", onStatus);

    if (socket.connected) onConnect();

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("market:price", onPrice);
      socket.off("market:candle", onCandle);
      socket.off("signal:new", onSignal);
      socket.off("bot:status", onStatus);
    };
  }, [symbol, interval, regionCode]);

  async function handleGenerateBrief() {
    setBriefLoading(true);
    setBriefError("");
    try {
      const data = await getMarketBrief({ symbol, interval, region: regionCode });
      setAiBrief(data);
      addLog(`AI market summary ready for ${symbol} (${interval})`);
    } catch (error) {
      setBriefError(error.response?.data?.message || "Could not generate an AI summary right now.");
    } finally {
      setBriefLoading(false);
    }
  }

  async function handleTestRegion() {
    setTestingRegion(true);
    try {
      const result = await testRegionFeed({ region: regionCode, symbol });
      setRegionTest(result);
      addLog(
        result.ok
          ? `${region.shortName} feed connected in ${result.latencyMs}ms`
          : `${region.shortName} feed check failed`
      );
    } catch (error) {
      setRegionTest({ ok: false, error: error.response?.data?.message || error.message });
    } finally {
      setTestingRegion(false);
    }
  }

  return (
    <div className="terminal-layout">
      {/* Compact Edge-to-Edge Live Ticker & Controls Strip */}
      <section className="ticker-strip">
        <div className="ticker-controls">
          <select
            aria-label="Market Pair"
            className="ticker-select"
            value={symbol}
            onChange={(event) => setSymbol(event.target.value)}
          >
            {options.symbols.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>

          <div className="chart-btn-group" role="group" aria-label="Timeframe">
            {options.intervals.map((item) => (
              <button
                key={item}
                type="button"
                className={interval === item ? "chart-btn active" : "chart-btn"}
                onClick={() => setIntervalValue(item)}
              >
                {item}
              </button>
            ))}
          </div>

          <div className="ticker-price-block">
            <strong className="ticker-price">
              {livePrice
                ? `$${Number(livePrice).toLocaleString(undefined, { maximumFractionDigits: 2 })}`
                : "Loading..."}
            </strong>
            {region.currency !== "USD" && livePrice && (
              <span className="local-price-value">≈ {formatLocalMoney(livePrice)}</span>
            )}
          </div>

          <span className={connected ? "status online" : "status offline"}>
            {connected ? `Live · ${clock}` : "Reconnecting..."}
          </span>
        </div>

        <div className="ticker-actions">
          <button type="button" className="btn-sm" disabled={testingRegion} onClick={handleTestRegion}>
            {testingRegion ? "Checking..." : "Check Feed"}
          </button>
          <button
            type="button"
            className="btn-sm btn-primary"
            disabled={briefLoading}
            onClick={handleGenerateBrief}
          >
            {briefLoading ? "Asking AI..." : "AI Market Summary"}
          </button>
        </div>
      </section>

      {regionTest && (
        <section className={`compact-banner ${regionTest.ok ? "ok" : "fail"}`}>
          {regionTest.ok ? (
            <span>
              <strong>
                {region.flag} {region.name} Connected
              </strong>{" "}
              · {regionTest.latencyMs}ms · {symbol}: ${Number(regionTest.priceUsd).toLocaleString()}
              {region.currency !== "USD" && ` (≈ ${formatLocalMoney(regionTest.priceUsd)})`} ·{" "}
              <code>{regionTest.activeEndpoint}</code>
            </span>
          ) : (
            <span>
              Could not reach {region.name} feed: {regionTest.error || "Using saved chart history."}
            </span>
          )}
          <button type="button" className="btn-sm" onClick={() => setRegionTest(null)}>
            Dismiss
          </button>
        </section>
      )}

      {/* Full-Screen Split Workspace: Huge Chart Left + Docked Trading Rail Right */}
      <div className="terminal-workspace">
        <div className="terminal-chart-area">
          <CandleChart candles={candles} symbol={symbol} interval={interval} signal={latestSignal} />

          {(aiBrief || briefError) && (
            <section className="panel">
              <div className="panel-header">
                <div>
                  <p className="label">Gemini AI Summary · {region.flag} {region.shortName}</p>
                  <h2>
                    {symbol} ({interval}) Market Overview
                  </h2>
                </div>
                <div className="ai-header-meta">
                  {aiBrief?.model && <span className="chat-model-tag">{aiBrief.model}</span>}
                  <button
                    type="button"
                    className="btn-sm"
                    onClick={() => {
                      setAiBrief(null);
                      setBriefError("");
                    }}
                  >
                    Close
                  </button>
                </div>
              </div>
              {briefError && <p className="error-text">{briefError}</p>}
              {aiBrief && (
                <>
                  <p className="ai-text">{aiBrief.brief}</p>
                  {aiBrief.tradeAction && (
                    <TradeActionBar
                      action={aiBrief.tradeAction}
                      onTradeExecuted={(trade) =>
                        addLog(`AI ${trade.type} trade opened for ${symbol} (#${trade.id})`)
                      }
                    />
                  )}
                </>
              )}
            </section>
          )}
        </div>

        <aside className="terminal-dock">
          <div className="dock-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={dockTab === "trade"}
              className={dockTab === "trade" ? "dock-tab active" : "dock-tab"}
              onClick={() => setDockTab("trade")}
            >
              Signal &amp; Trade
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={dockTab === "indicators"}
              className={dockTab === "indicators" ? "dock-tab active" : "dock-tab"}
              onClick={() => setDockTab("indicators")}
            >
              Indicators
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={dockTab === "activity"}
              className={dockTab === "activity" ? "dock-tab active" : "dock-tab"}
              onClick={() => setDockTab("activity")}
            >
              Alerts ({alerts.length})
            </button>
          </div>

          <div className="dock-body">
            {dockTab === "trade" && (
              <>
                <SignalCard signal={latestSignal} />
                <PaperTradePanel symbol={symbol} latestSignal={latestSignal} livePrice={livePrice} onLog={addLog} />
              </>
            )}

            {dockTab === "indicators" && <IndicatorPanel candles={candles} />}

            {dockTab === "activity" && (
              <>
                <section className="panel">
                  <div className="panel-header">
                    <div>
                      <p className="label">Unified System Alerts</p>
                      <h2>Live Alerts ({alerts.length})</h2>
                    </div>
                    <div className="ai-header-meta">
                      <button
                        type="button"
                        className="btn-sm"
                        onClick={() => botAlerts?.previewAlertSound()}
                      >
                        Test Sound
                      </button>
                      {alerts.length > 0 && (
                        <button
                          type="button"
                          className="btn-sm"
                          onClick={() => botAlerts?.clearHistory()}
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="quick-prompts" style={{ marginBottom: 10 }}>
                    <button
                      type="button"
                      className={botAlerts?.alertsEnabled ? "btn-sm btn-buy-outline" : "btn-sm btn-danger"}
                      onClick={() => botAlerts?.toggleAlertsEnabled()}
                    >
                      {botAlerts?.alertsEnabled ? "All Alerts: ON" : "All Alerts: OFF"}
                    </button>
                    <button
                      type="button"
                      className={botAlerts?.buyAlertsEnabled ? "btn-sm btn-buy-outline" : "btn-sm"}
                      onClick={() => botAlerts?.toggleAlertType("BUY")}
                    >
                      Buy: {botAlerts?.buyAlertsEnabled ? "ON" : "OFF"}
                    </button>
                    <button
                      type="button"
                      className={botAlerts?.sellAlertsEnabled ? "btn-sm btn-sell-outline" : "btn-sm"}
                      onClick={() => botAlerts?.toggleAlertType("SELL")}
                    >
                      Sell: {botAlerts?.sellAlertsEnabled ? "ON" : "OFF"}
                    </button>
                    <button
                      type="button"
                      className={botAlerts?.exitAlertsEnabled ? "btn-sm btn-primary" : "btn-sm"}
                      onClick={() => botAlerts?.toggleAlertType("EXIT")}
                    >
                      Exit: {botAlerts?.exitAlertsEnabled ? "ON" : "OFF"}
                    </button>
                  </div>
                  <div className="log-list">
                    {alerts.map((alert) => (
                      <p key={alert.id}>
                        <span
                          className={`rating-badge ${
                            alert.action === "BUY"
                              ? "buy"
                              : alert.action === "SELL" || alert.action === "WARNING"
                              ? "sell"
                              : "neutral"
                          }`}
                          style={{ marginRight: 6 }}
                        >
                          {alert.action}
                        </span>
                        <strong>{formatRegionTime(alert.timestamp)}</strong> · {alert.message}
                      </p>
                    ))}
                    {!alerts.length && (
                      <p className="empty">No alerts yet. Every Buy, Sell, Exit, and Price alert will appear here with your custom sound.</p>
                    )}
                  </div>
                </section>
                <LiveActivityLog logs={logs} />
              </>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

export default Dashboard;
