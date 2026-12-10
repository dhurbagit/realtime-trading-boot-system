import { useEffect, useState } from "react";
import { getAiStatus, updateGeminiConfig } from "../api/aiApi";
import { getSettings, saveSettings } from "../api/settingsApi";

function Settings({ user }) {
  const [settings, setSettings] = useState({
    symbol: "BTCUSDT",
    interval: "1m",
    riskPerTrade: 1,
    maxOpenTrades: 3,
    isEnabled: true,
    paperTradingOnly: true,
    aiExplanationEnabled: true
  });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [aiStatus, setAiStatus] = useState(null);
  const [geminiForm, setGeminiForm] = useState({ apiKey: "", model: "gemini-3.5-flash-lite" });
  const [aiMessage, setAiMessage] = useState("");
  const [aiError, setAiError] = useState("");

  const isAdmin = (user?.level ?? 0) >= 4;

  useEffect(() => {
    getSettings()
      .then((data) => setSettings((prev) => ({ ...prev, ...data })))
      .catch(() => null);

    getAiStatus()
      .then((data) => {
        setAiStatus(data);
        if (data?.primaryModel) {
          setGeminiForm((prev) => ({ ...prev, model: data.primaryModel }));
        }
      })
      .catch(() => null);
  }, []);

  async function handleSave(event) {
    event.preventDefault();
    setMessage("");
    setError("");
    try {
      const saved = await saveSettings(settings);
      setSettings((prev) => ({ ...prev, ...saved }));
      setMessage("Settings saved");
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    }
  }

  async function handleSaveGemini(event) {
    event.preventDefault();
    setAiMessage("");
    setAiError("");
    try {
      const payload = { model: geminiForm.model };
      if (geminiForm.apiKey.trim()) {
        payload.apiKey = geminiForm.apiKey.trim();
      }
      const updated = await updateGeminiConfig(payload);
      setAiStatus(updated);
      setGeminiForm((prev) => ({ ...prev, apiKey: "" }));
      setAiMessage("Gemini AI key & model updated");
    } catch (err) {
      setAiError(err.response?.data?.message || err.message);
    }
  }

  return (
    <div className="admin-stack">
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
        {error && <p className="error-text">{error}</p>}
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="label">Gemini AI Integration</p>
            <h2>API Key &amp; Model Configuration</h2>
          </div>
          <span className={`status ${aiStatus?.configured ? "online" : "offline"}`}>
            {aiStatus?.configured ? "Connected" : "Not Configured"}
          </span>
        </div>

        <div className="indicator-list">
          <div><span>Provider</span><strong>{aiStatus?.provider || "Google Gemini (@google/genai)"}</strong></div>
          <div><span>Active API Key</span><strong>{aiStatus?.maskedKey || "Not set"}</strong></div>
          <div><span>Primary Model</span><strong>{aiStatus?.primaryModel || "-"}</strong></div>
          <div><span>Fallback Models</span><strong>{aiStatus?.fallbackModels?.join(", ") || "-"}</strong></div>
        </div>

        {isAdmin ? (
          <form className="settings-grid" style={{ marginTop: 16 }} onSubmit={handleSaveGemini}>
            <label>
              Update Gemini API Key (leave blank to keep current key)
              <input
                type="password"
                placeholder="Enter new Gemini API key..."
                value={geminiForm.apiKey}
                onChange={(event) => setGeminiForm({ ...geminiForm, apiKey: event.target.value })}
              />
            </label>
            <label>
              Gemini Model
              <select
                value={geminiForm.model}
                onChange={(event) => setGeminiForm({ ...geminiForm, model: event.target.value })}
              >
                {(aiStatus?.availableModels || ["gemini-3.5-flash-lite", "gemini-4-hydrogen", "gemini-3.1-flash-lite"]).map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </label>
            <button type="submit">Update Gemini Configuration</button>
          </form>
        ) : (
          <p className="reason" style={{ marginTop: 12 }}>
            Gemini AI is active for your account. Only Admin (Level 4+) can rotate the API key.
          </p>
        )}

        {aiMessage && <p className="reason">{aiMessage}</p>}
        {aiError && <p className="error-text">{aiError}</p>}
      </section>
    </div>
  );
}

export default Settings;
