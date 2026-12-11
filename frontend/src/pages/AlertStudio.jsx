import { useState } from "react";
import { openPaperTrade } from "../api/paperTradeApi";
import { triggerTestAlert } from "../api/settingsApi";
import { useBotAlerts } from "../context/BotAlertContext.jsx";
import { useRegion } from "../context/RegionContext.jsx";
import { playSystemAlertSound, unlockAlertAudio } from "../utils/alertSound.js";

const ALL_SYMBOLS = ["BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT", "XRPUSDT"];

function AlertStudio() {
  const {
    rules,
    catalog,
    history,
    alertsEnabled,
    setRules,
    updateRules,
    toggleAlertsEnabled,
    clearHistory,
    previewAlertSound
  } = useBotAlerts();
  const { formatRegionTime } = useRegion();
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(null);
  const [testSymbol, setTestSymbol] = useState("BTCUSDT");
  const [savedMsg, setSavedMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  function toggleEntryRule(id) {
    const exists = rules.entryRules.includes(id);
    const next = exists ? rules.entryRules.filter((r) => r !== id) : [...rules.entryRules, id];
    setRules({ ...rules, entryRules: next });
  }

  function toggleExitRule(id) {
    const exists = rules.exitRules.includes(id);
    const next = exists ? rules.exitRules.filter((r) => r !== id) : [...rules.exitRules, id];
    setRules({ ...rules, exitRules: next });
  }

  function toggleSymbol(symbol) {
    const current = rules.alertChannels.watchedSymbols || [];
    const exists = current.includes(symbol);
    const next = exists ? current.filter((s) => s !== symbol) : [...current, symbol];
    setRules({
      ...rules,
      alertChannels: { ...rules.alertChannels, watchedSymbols: next }
    });
  }

  function toggleChannel(key) {
    setRules({
      ...rules,
      alertChannels: {
        ...rules.alertChannels,
        [key]: !rules.alertChannels[key]
      }
    });
  }

  async function enableBrowserNotifications() {
    if (!("Notification" in window)) {
      setErrorMsg("Desktop notifications are not supported by this browser.");
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === "granted") {
      setRules({
        ...rules,
        alertChannels: { ...rules.alertChannels, browser: true }
      });
      setSavedMsg("Desktop browser notifications enabled!");
    } else {
      setErrorMsg("Browser notification permission was denied.");
    }
  }

  async function handleSave() {
    setSaving(true);
    setSavedMsg("");
    setErrorMsg("");
    try {
      await updateRules(rules);
      setSavedMsg("Your real-time Buy, Sell, and Exit alert rules are saved and running live!");
    } catch (err) {
      setErrorMsg(err.response?.data?.message || "Could not save alert rules.");
    } finally {
      setSaving(false);
    }
  }

  async function handleTest(action) {
    unlockAlertAudio();
    setTesting(action);
    setErrorMsg("");
    try {
      await triggerTestAlert({ action, symbol: testSymbol });
    } catch (err) {
      setErrorMsg(err.response?.data?.message || "Could not trigger test alert.");
    } finally {
      setTesting(null);
    }
  }

  async function handleTradeFromHistory(alert) {
    unlockAlertAudio();
    try {
      const trade = await openPaperTrade({
        symbol: alert.symbol,
        type: alert.action,
        quantity: 0.01,
        entryPrice: alert.price,
        stopLoss: alert.stopLoss,
        takeProfit: alert.takeProfit,
        reason: `Alert Studio ${alert.action} on ${alert.symbol}`
      });
      if (rules.alertChannels?.sound !== false) {
        playSystemAlertSound({ force: true });
      }
      setSavedMsg(`Practice ${alert.action} #${trade.id} opened for ${alert.symbol} at $${Number(trade.entryPrice).toFixed(2)}`);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || "Could not open trade.");
    }
  }

  const entryOptions = catalog.entryOptions || [];
  const exitOptions = catalog.exitOptions || [];
  const ch = rules.alertChannels;

  return (
    <div className="page-stack">
      {/* Top Action & Live Test Simulator Bar */}
      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="label">Creative Real-Time Bot Studio</p>
            <h2>Multi-Rule Buy, Sell &amp; Exit Alert Center</h2>
          </div>
          <div className="ai-header-meta">
            <button
              type="button"
              className={alertsEnabled ? "btn-sm btn-buy" : "btn-sm btn-danger"}
              onClick={toggleAlertsEnabled}
            >
              {alertsEnabled ? "Alerts Enabled (ON)" : "Alerts Disabled (OFF)"}
            </button>
            <select
              style={{ width: "auto" }}
              aria-label="Test coin"
              value={testSymbol}
              onChange={(e) => setTestSymbol(e.target.value)}
            >
              {ALL_SYMBOLS.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <button
              type="button"
              className="btn-buy-outline btn-sm"
              disabled={testing === "BUY"}
              onClick={() => handleTest("BUY")}
            >
              Test Buy Alert
            </button>
            <button
              type="button"
              className="btn-sell-outline btn-sm"
              disabled={testing === "SELL"}
              onClick={() => handleTest("SELL")}
            >
              Test Sell Alert
            </button>
            <button
              type="button"
              className="btn-sm"
              disabled={testing === "EXIT"}
              onClick={() => handleTest("EXIT")}
            >
              Test Exit Alert
            </button>
            <button
              type="button"
              className="btn-sm"
              onClick={previewAlertSound}
            >
              Play Alert Sound
            </button>
            <button type="button" className="btn-primary" disabled={saving} onClick={handleSave}>
              {saving ? "Saving..." : "Save Alert Rules"}
            </button>
          </div>
        </div>
        <p className="helper-text" style={{ marginBottom: 0 }}>
          Pick as many Buy/Sell triggers, Exit protections, watched coins, and alert channels (Popups, Sound Chimes, Voice, Desktop Alerts) as you like. Every alert includes one-click Buy, Sell, or Exit buttons!
        </p>
        {savedMsg && <p className="success-text">{savedMsg}</p>}
        {errorMsg && <p className="error-text">{errorMsg}</p>}
      </section>

      <div className="dashboard-lower-grid">
        {/* 1. Multi-Select Entry Rules (When to Alert Buy / Sell) */}
        <section className="panel">
          <div className="panel-header">
            <div>
              <p className="label">Step 1 · Entry Triggers (Multi-Select)</p>
              <h2>When to Alert BUY &amp; SELL ({rules.entryRules.length} Selected)</h2>
            </div>
            <div className="ai-header-meta">
              <button
                type="button"
                className="btn-sm"
                onClick={() => setRules({ ...rules, entryRules: entryOptions.map((o) => o.id) })}
              >
                Select All
              </button>
            </div>
          </div>

          <div className="rule-cards-grid">
            {entryOptions.map((opt) => {
              const active = rules.entryRules.includes(opt.id);
              return (
                <button
                  key={opt.id}
                  type="button"
                  className={`rule-card ${active ? "active" : ""}`}
                  onClick={() => toggleEntryRule(opt.id)}
                >
                  <div className="rule-card-top">
                    <strong>{opt.label}</strong>
                    <span className={`rating-badge ${active ? "buy" : "neutral"}`}>
                      {active ? "ON" : "OFF"}
                    </span>
                  </div>
                  <span className="rule-card-desc">{opt.description}</span>
                </button>
              );
            })}
          </div>

          <div className="settings-grid" style={{ marginTop: 12 }}>
            <label>
              Minimum Rules Needed to Fire Buy/Sell Alert
              <select
                value={rules.minRulesMatch}
                onChange={(e) => setRules({ ...rules, minRulesMatch: Number(e.target.value) })}
              >
                <option value={1}>1 rule (Most frequent alerts)</option>
                <option value={2}>2 rules aligned (Recommended)</option>
                <option value={3}>3 rules aligned (Stronger confirmation)</option>
                <option value={4}>4 rules aligned (Very selective)</option>
              </select>
            </label>
          </div>
        </section>

        {/* 2. Multi-Select Exit Rules (When to Alert EXIT & Protect Profit) */}
        <section className="panel">
          <div className="panel-header">
            <div>
              <p className="label">Step 2 · Exit &amp; Profit Protection (Multi-Select)</p>
              <h2>When to Alert EXIT ({rules.exitRules.length} Selected)</h2>
            </div>
            <div className="ai-header-meta">
              <button
                type="button"
                className="btn-sm"
                onClick={() => setRules({ ...rules, exitRules: exitOptions.map((o) => o.id) })}
              >
                Select All
              </button>
            </div>
          </div>

          <div className="rule-cards-grid">
            {exitOptions.map((opt) => {
              const active = rules.exitRules.includes(opt.id);
              return (
                <button
                  key={opt.id}
                  type="button"
                  className={`rule-card ${active ? "active" : ""}`}
                  onClick={() => toggleExitRule(opt.id)}
                >
                  <div className="rule-card-top">
                    <strong>{opt.label}</strong>
                    <span className={`rating-badge ${active ? "buy" : "neutral"}`}>
                      {active ? "ON" : "OFF"}
                    </span>
                  </div>
                  <span className="rule-card-desc">{opt.description}</span>
                </button>
              );
            })}
          </div>

          <div className="settings-grid" style={{ marginTop: 12 }}>
            <label>
              Trailing Stop Pullback (%)
              <input
                type="number"
                step="0.1"
                min="0.1"
                max="15"
                value={rules.trailingStopPct}
                onChange={(e) => setRules({ ...rules, trailingStopPct: Number(e.target.value) })}
              />
            </label>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={rules.autoCloseOnExit}
                onChange={(e) => setRules({ ...rules, autoCloseOnExit: e.target.checked })}
              />
              Auto-close open practice trade on Exit trigger (uncheck to confirm manually)
            </label>
          </div>
        </section>
      </div>

      {/* 3. Multi-Select Coins & Creative Alert Channels */}
      <div className="dashboard-lower-grid">
        <section className="panel">
          <div className="panel-header">
            <div>
              <p className="label">Step 3 · Channels &amp; Watched Coins</p>
              <h2>How &amp; Where to Alert You</h2>
            </div>
            <button type="button" className="btn-sm" onClick={enableBrowserNotifications}>
              Enable Desktop Alerts
            </button>
          </div>

          <div className="settings-grid" style={{ marginBottom: 12 }}>
            <label className="checkbox-label">
              <input type="checkbox" checked={ch.alertOnBuy} onChange={() => toggleChannel("alertOnBuy")} />
              Alert on BUY opportunities
            </label>
            <label className="checkbox-label">
              <input type="checkbox" checked={ch.alertOnSell} onChange={() => toggleChannel("alertOnSell")} />
              Alert on SELL opportunities
            </label>
            <label className="checkbox-label">
              <input type="checkbox" checked={ch.alertOnExit} onChange={() => toggleChannel("alertOnExit")} />
              Alert on EXIT / Take Profit / Stop Loss
            </label>
            <label className="checkbox-label">
              <input type="checkbox" checked={ch.toast} onChange={() => toggleChannel("toast")} />
              Live On-Screen Popups (with Buy/Sell buttons)
            </label>
            <label className="checkbox-label">
              <input type="checkbox" checked={ch.sound} onChange={() => toggleChannel("sound")} />
              Custom Alert Sound
            </label>
            <label className="checkbox-label">
              <input type="checkbox" checked={ch.voice} onChange={() => toggleChannel("voice")} />
              Spoken Voice Announcements
            </label>
            <label className="checkbox-label">
              <input type="checkbox" checked={ch.browser} onChange={() => toggleChannel("browser")} />
              Browser Desktop Notifications
            </label>
          </div>

          <p className="label" style={{ marginBottom: 8 }}>
            Watched Coins (Select Multiple)
          </p>
          <div className="quick-prompts">
            {ALL_SYMBOLS.map((sym) => {
              const active = (ch.watchedSymbols || []).includes(sym);
              return (
                <button
                  key={sym}
                  type="button"
                  className={active ? "btn-primary btn-sm" : "btn-sm"}
                  onClick={() => toggleSymbol(sym)}
                >
                  {active ? `✓ ${sym}` : sym}
                </button>
              );
            })}
          </div>
        </section>

        {/* 4. Live Real-Time Buy / Sell / Exit Alert Feed */}
        <section className="panel">
          <div className="panel-header">
            <div>
              <p className="label">Real-Time Bot Stream</p>
              <h2>Recent Buy / Sell / Exit Alerts ({history.length})</h2>
            </div>
            {history.length > 0 && (
              <button type="button" className="btn-sm" onClick={clearHistory}>
                Clear Feed
              </button>
            )}
          </div>

          <div className="log-list" style={{ maxHeight: 340 }}>
            {history.map((alert) => (
              <article key={alert.id} className="trade-row">
                <div>
                  <div className="chart-heading-row">
                    <span
                      className={`rating-badge ${
                        alert.action === "BUY" ? "buy" : alert.action === "SELL" ? "sell" : "neutral"
                      }`}
                    >
                      {alert.action}
                    </span>
                    <strong>{alert.symbol}</strong>
                    <span>{formatRegionTime(alert.timestamp)}</span>
                  </div>
                  <span>{alert.message}</span>
                </div>
                {(alert.action === "BUY" || alert.action === "SELL") && (
                  <button
                    type="button"
                    className={`btn-sm ${alert.action === "BUY" ? "btn-buy" : "btn-sell"}`}
                    onClick={() => handleTradeFromHistory(alert)}
                  >
                    {alert.action} Now
                  </button>
                )}
              </article>
            ))}
            {!history.length && (
              <p className="empty">
                No alerts fired yet. Click "Test Buy Alert", "Test Sell Alert", or "Test Exit Alert" above to preview live popups, sound chimes, and 1-click trading!
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

export default AlertStudio;
