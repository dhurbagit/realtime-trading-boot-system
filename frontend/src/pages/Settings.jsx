import { useEffect, useState } from "react";
import { getSettings, saveSettings } from "../api/settingsApi";

function Settings() {
  const [settings, setSettings] = useState({
    symbol: "BTCUSDT",
    interval: "1m",
    riskPerTrade: 1,
    maxOpenTrades: 3,
    isEnabled: true,
    paperTradingOnly: true,
    aiExplanationEnabled: false
  });
  const [message, setMessage] = useState("");

  useEffect(() => {
    getSettings().then((data) => setSettings({ ...settings, ...data })).catch(() => null);
  }, []);

  async function handleSave(event) {
    event.preventDefault();
    const saved = await saveSettings(settings);
    setSettings({ ...settings, ...saved });
    setMessage("Settings saved");
  }

  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <p className="label">Settings</p>
          <h2>Bot Configuration</h2>
        </div>
      </div>
      <form className="settings-grid" onSubmit={handleSave}>
        <label>Default Symbol<input value={settings.symbol} onChange={(event) => setSettings({ ...settings, symbol: event.target.value.toUpperCase() })} /></label>
        <label>Default Interval
          <select value={settings.interval} onChange={(event) => setSettings({ ...settings, interval: event.target.value })}>
            {["1m", "5m", "15m", "1h", "4h"].map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label>Risk Per Trade %<input type="number" step="0.1" value={settings.riskPerTrade} onChange={(event) => setSettings({ ...settings, riskPerTrade: Number(event.target.value) })} /></label>
        <label>Max Open Trades<input type="number" value={settings.maxOpenTrades} onChange={(event) => setSettings({ ...settings, maxOpenTrades: Number(event.target.value) })} /></label>
        <label><input type="checkbox" checked={settings.isEnabled} onChange={(event) => setSettings({ ...settings, isEnabled: event.target.checked })} /> Enable Signal Creation</label>
        <label><input type="checkbox" checked={settings.paperTradingOnly} readOnly /> Paper Trading Mode Only</label>
        <label><input type="checkbox" checked={settings.aiExplanationEnabled} onChange={(event) => setSettings({ ...settings, aiExplanationEnabled: event.target.checked })} /> AI Explanation Enabled</label>
        <button type="submit">Save Settings</button>
      </form>
      {message && <p className="reason">{message}</p>}
    </section>
  );
}

export default Settings;
