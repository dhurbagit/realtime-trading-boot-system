import { useEffect, useRef, useState } from "react";
import {
  createAlert,
  deleteAlert,
  getAlerts,
  getScreener,
  getScreenerHistory,
  refreshScreener
} from "../api/tradingviewApi";
import { useRegion } from "../context/RegionContext.jsx";
import socket from "../sockets/socket.js";

const CONDITION_LABELS = {
  PRICE_ABOVE: "Price rises above",
  PRICE_BELOW: "Price drops below",
  RSI_ABOVE: "RSI (14) rises above",
  RSI_BELOW: "RSI (14) drops below"
};

function TradingViewEmbed({ scriptUrl, config, height = 420 }) {
  const containerRef = useRef(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;
    container.innerHTML = "";

    const wrapper = document.createElement("div");
    wrapper.className = "tradingview-widget-container__widget";
    container.appendChild(wrapper);

    const script = document.createElement("script");
    script.src = scriptUrl;
    script.async = true;
    script.innerHTML = JSON.stringify(config);
    container.appendChild(script);

    return () => {
      container.innerHTML = "";
    };
  }, [scriptUrl, JSON.stringify(config)]);

  return <div ref={containerRef} style={{ height, width: "100%", overflow: "hidden" }} />;
}

function ScreenerAlerts() {
  const { region, formatLocalMoney, formatRegionTime } = useRegion();
  const [rows, setRows] = useState([]);
  const [totalHistory, setTotalHistory] = useState(0);
  const [filterRating, setFilterRating] = useState("ALL");
  const [selectedSymbol, setSelectedSymbol] = useState("BTCUSDT");
  const [historyRows, setHistoryRows] = useState([]);
  const [refreshing, setRefreshing] = useState(false);

  const [alerts, setAlerts] = useState([]);
  const [alertForm, setAlertForm] = useState({
    symbol: "BTCUSDT",
    condition: "PRICE_ABOVE",
    targetValue: "",
    note: ""
  });
  const [alertMessage, setAlertMessage] = useState("");
  const [alertError, setAlertError] = useState("");

  async function loadAll() {
    const [scr, al] = await Promise.all([
      getScreener().catch(() => ({ rows: [], totalHistorySnapshots: 0 })),
      getAlerts().catch(() => [])
    ]);
    setRows(scr.rows || []);
    setTotalHistory(scr.totalHistorySnapshots || 0);
    setAlerts(al || []);
  }

  useEffect(() => {
    loadAll();

    const onScreenerUpdate = (updatedRows) => {
      if (Array.isArray(updatedRows) && updatedRows.length) {
        setRows(updatedRows);
        setTotalHistory((prev) => prev + updatedRows.length);
      }
    };
    const onAlertTriggered = (triggered) => {
      setAlerts((prev) => prev.map((a) => (a.id === triggered.id ? triggered : a)));
    };

    socket.on("screener:update", onScreenerUpdate);
    socket.on("alert:triggered", onAlertTriggered);

    return () => {
      socket.off("screener:update", onScreenerUpdate);
      socket.off("alert:triggered", onAlertTriggered);
    };
  }, []);

  useEffect(() => {
    getScreenerHistory(selectedSymbol, 25)
      .then(setHistoryRows)
      .catch(() => setHistoryRows([]));
  }, [selectedSymbol, totalHistory]);

  async function handleRefreshNow() {
    setRefreshing(true);
    try {
      const data = await refreshScreener();
      setRows(data.rows || []);
      setTotalHistory(data.totalHistorySnapshots || 0);
    } finally {
      setRefreshing(false);
    }
  }

  async function handleCreateAlert(event) {
    event.preventDefault();
    setAlertMessage("");
    setAlertError("");
    try {
      const created = await createAlert(alertForm);
      setAlerts((prev) => [created, ...prev]);
      setAlertForm((prev) => ({ ...prev, targetValue: "", note: "" }));
      setAlertMessage(`Alert saved for ${created.symbol?.name}. We will notify you automatically when it triggers.`);
    } catch (err) {
      setAlertError(err.response?.data?.message || "Could not create alert.");
    }
  }

  async function handleDeleteAlert(id) {
    try {
      await deleteAlert(id);
      setAlerts((prev) => prev.filter((a) => a.id !== id));
    } catch (err) {
      setAlertError(err.response?.data?.message || "Could not remove alert.");
    }
  }

  const filteredRows =
    filterRating === "ALL" ? rows : rows.filter((r) => r.rating === filterRating);

  return (
    <div className="page-stack">
      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="label">Live Market Overview</p>
            <h2>Market Screener ({totalHistory.toLocaleString()} History Snapshots Saved)</h2>
          </div>
          <div className="ai-header-meta">
            <select
              style={{ width: "auto" }}
              aria-label="Filter by signal rating"
              value={filterRating}
              onChange={(e) => setFilterRating(e.target.value)}
            >
              <option value="ALL">All Ratings</option>
              <option value="STRONG BUY">Strong Buy</option>
              <option value="BUY">Buy</option>
              <option value="NEUTRAL">Neutral</option>
              <option value="SELL">Sell</option>
              <option value="STRONG SELL">Strong Sell</option>
            </select>
            <button type="button" className="btn-primary" disabled={refreshing} onClick={handleRefreshNow}>
              {refreshing ? "Updating..." : "Refresh Prices"}
            </button>
          </div>
        </div>
        <p className="helper-text">
          Click any coin row below to inspect its saved price history for market study.
        </p>

        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Coin</th>
                <th>Live Price</th>
                <th>24h Change</th>
                <th>24h High / Low</th>
                <th>RSI (14)</th>
                <th>Rating</th>
                <th>Updated</th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.map((row) => (
                <tr
                  key={row.symbol}
                  className={selectedSymbol === row.symbol ? "active-row" : ""}
                  style={{ cursor: "pointer" }}
                  onClick={() => setSelectedSymbol(row.symbol)}
                >
                  <td><strong>{row.symbol}</strong></td>
                  <td>
                    <strong>${row.price.toLocaleString(undefined, { maximumFractionDigits: 4 })}</strong>
                    {region.currency !== "USD" && (
                      <div className="local-price-value">≈ {formatLocalMoney(row.price)}</div>
                    )}
                  </td>
                  <td className={row.changePercent >= 0 ? "up-text" : "down-text"}>
                    <strong>
                      {row.changePercent >= 0 ? "+" : ""}
                      {row.changePercent.toFixed(2)}%
                    </strong>
                  </td>
                  <td>
                    ${row.high24h.toLocaleString()} / ${row.low24h.toLocaleString()}
                  </td>
                  <td>{row.rsi14 !== null ? row.rsi14.toFixed(1) : "-"}</td>
                  <td>
                    <span className={`rating-badge ${row.rating.toLowerCase().replace(" ", "-")}`}>
                      {row.rating}
                    </span>
                  </td>
                  <td>{formatRegionTime(row.capturedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!filteredRows.length && <p className="empty" style={{ marginTop: 12 }}>Loading live market data...</p>}
        </div>
      </section>

      <div className="dashboard-lower-grid">
        <section className="panel">
          <div className="panel-header">
            <div>
              <p className="label">Automatic Notifications</p>
              <h2>Price &amp; RSI Alerts</h2>
            </div>
          </div>
          <p className="helper-text">
            Set a target price or RSI level — the server monitors live prices and alerts you automatically.
          </p>

          <form className="settings-grid" onSubmit={handleCreateAlert}>
            <label>
              Market Pair
              <select value={alertForm.symbol} onChange={(e) => setAlertForm({ ...alertForm, symbol: e.target.value })}>
                {["BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT", "XRPUSDT"].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label>
              Trigger Condition
              <select
                value={alertForm.condition}
                onChange={(e) => setAlertForm({ ...alertForm, condition: e.target.value })}
              >
                <option value="PRICE_ABOVE">Price rises above (USD)</option>
                <option value="PRICE_BELOW">Price drops below (USD)</option>
                <option value="RSI_ABOVE">RSI (14) rises above</option>
                <option value="RSI_BELOW">RSI (14) drops below</option>
              </select>
            </label>
            <label>
              Target Value
              <input
                type="number"
                step="any"
                required
                placeholder="e.g. 50000 or 70"
                value={alertForm.targetValue}
                onChange={(e) => setAlertForm({ ...alertForm, targetValue: e.target.value })}
              />
            </label>
            <label>
              Reminder Note (Optional)
              <input
                placeholder="e.g. Watch for breakout"
                value={alertForm.note}
                onChange={(e) => setAlertForm({ ...alertForm, note: e.target.value })}
              />
            </label>
            <button type="submit" className="btn-primary">Create Alert</button>
          </form>

          {alertMessage && <p className="success-text">{alertMessage}</p>}
          {alertError && <p className="error-text">{alertError}</p>}

          <div className="table-list" style={{ marginTop: 14 }}>
            {alerts.map((alert) => (
              <article key={alert.id} className="trade-row">
                <div>
                  <strong>
                    {alert.symbol?.name} · {CONDITION_LABELS[alert.condition] || alert.condition}{" "}
                    {Number(alert.targetValue)}
                  </strong>
                  <span>
                    Status: {alert.status === "ACTIVE" ? "Watching live" : alert.status}
                    {alert.triggeredPrice ? ` (triggered at ${Number(alert.triggeredPrice).toFixed(2)})` : ""}
                    {alert.note ? ` · ${alert.note}` : ""}
                  </span>
                </div>
                <button type="button" className="btn-sm btn-danger" onClick={() => handleDeleteAlert(alert.id)}>
                  Remove
                </button>
              </article>
            ))}
            {!alerts.length && <p className="empty">No alerts yet — create your first price or RSI alert above.</p>}
          </div>
        </section>

        <section className="panel">
          <div className="panel-header">
            <div>
              <p className="label">Saved Market Study History</p>
              <h2>{selectedSymbol} Recent Snapshots ({historyRows.length})</h2>
            </div>
          </div>
          <p className="helper-text">
            Automatically saved every minute so you can review how price, RSI, and ratings evolved over time.
          </p>
          <div className="log-list" style={{ maxHeight: 380 }}>
            {historyRows
              .slice()
              .reverse()
              .map((h) => (
                <p key={h.id}>
                  <strong>{formatRegionTime(h.capturedAt)}</strong> · ${h.price.toFixed(2)} ·{" "}
                  <span className={h.changePercent >= 0 ? "up-text" : "down-text"}>
                    {h.changePercent >= 0 ? "+" : ""}
                    {h.changePercent.toFixed(2)}%
                  </span>{" "}
                  · RSI {h.rsi14 !== null ? h.rsi14.toFixed(1) : "-"} · {h.rating}
                </p>
              ))}
            {!historyRows.length && <p className="empty">Collecting live snapshots for {selectedSymbol}...</p>}
          </div>
        </section>
      </div>

      <div className="dashboard-lower-grid">
        <section className="panel">
          <div className="panel-header">
            <div>
              <p className="label">TradingView Calendar</p>
              <h2>Global Economic Events</h2>
            </div>
          </div>
          <TradingViewEmbed
            scriptUrl="https://s3.tradingview.com/external-embedding/embed-widget-events.js"
            config={{
              colorTheme: "dark",
              isTransparent: true,
              width: "100%",
              height: 420,
              locale: "en",
              importanceFilter: "-1,0,1"
            }}
          />
        </section>

        <section className="panel">
          <div className="panel-header">
            <div>
              <p className="label">TradingView Feed</p>
              <h2>Latest Crypto &amp; Market News</h2>
            </div>
          </div>
          <TradingViewEmbed
            scriptUrl="https://s3.tradingview.com/external-embedding/embed-widget-timeline.js"
            config={{
              feedMode: "market",
              market: "crypto",
              isTransparent: true,
              displayMode: "regular",
              width: "100%",
              height: 420,
              colorTheme: "dark",
              locale: "en"
            }}
          />
        </section>
      </div>
    </div>
  );
}

export default ScreenerAlerts;
