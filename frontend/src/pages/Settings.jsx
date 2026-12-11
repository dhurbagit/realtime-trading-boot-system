import { useEffect, useState } from "react";
import { getAiStatus, updateGeminiConfig } from "../api/aiApi";
import { testRegionFeed } from "../api/marketApi";
import { getSettings, saveSettings } from "../api/settingsApi";
import { useRegion } from "../context/RegionContext.jsx";

function Settings({ user }) {
  const { regions, region, regionCode, selectRegion, formatLocalMoney } = useRegion();
  const [settings, setSettings] = useState({
    symbol: "BTCUSDT",
    interval: "1m",
    region: regionCode || "GLOBAL",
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

  const [testResult, setTestResult] = useState(null);
  const [testing, setTesting] = useState(false);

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

  useEffect(() => {
    setSettings((prev) => ({ ...prev, region: regionCode }));
  }, [regionCode]);

  async function handleSave(event) {
    event.preventDefault();
    setMessage("");
    setError("");
    try {
      const saved = await saveSettings(settings);
      setSettings((prev) => ({ ...prev, ...saved }));
      if (saved?.region) selectRegion(saved.region);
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

  async function handleTestSelectedRegion(codeToTest) {
    setTesting(true);
    setTestResult(null);
    try {
      const result = await testRegionFeed({
        region: codeToTest || regionCode,
        symbol: settings.symbol || "BTCUSDT"
      });
      setTestResult(result);
    } catch (err) {
      setTestResult({ ok: false, error: err.response?.data?.message || err.message });
    } finally {
      setTesting(false);
    }
  }

  return (
    <div className="admin-stack">
      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="label">Global Access</p>
            <h2>World Region &amp; Market Data Feed</h2>
          </div>
          <button
            type="button"
            className="btn-primary"
            disabled={testing}
            onClick={() => handleTestSelectedRegion(regionCode)}
          >
            {testing ? "Checking Connection..." : `Check ${region.shortName} Connection`}
          </button>
        </div>
        <p className="helper-text">
          Select your country or region to route live market prices automatically, see values in your local currency, use your local clock, and get region-aware AI summaries.
        </p>

        <div className="region-cards-grid">
          {regions.map((item) => {
            const active = item.code === regionCode;
            return (
              <button
                key={item.code}
                type="button"
                className={`region-card ${active ? "active" : ""}`}
                onClick={() => selectRegion(item.code)}
              >
                <div className="region-card-top">
                  <strong>
                    {item.flag} {item.shortName}
                  </strong>
                  <span className="role-badge">{item.currency}</span>
                </div>
                <span className="region-card-sub">{item.exchangeLabel}</span>
                <span className="region-card-sub">{item.timezone}</span>
              </button>
            );
          })}
        </div>

        <div className="indicator-list" style={{ marginTop: 14 }}>
          <div><span>Selected Region</span><strong>{region.flag} {region.name}</strong></div>
          <div><span>Exchange Feed</span><strong>{region.exchangeLabel}</strong></div>
          <div><span>Timezone &amp; Currency</span><strong>{region.timezone} · {region.currency} ({region.currencySymbol.trim()})</strong></div>
          <div><span>Regional Guidance</span><strong>{region.marketNote}</strong></div>
        </div>

        {testResult && (
          <div className={`ai-response-box region-test-banner ${testResult.ok ? "ok" : "fail"}`}>
            {testResult.ok ? (
              <p className="reason" style={{ margin: 0 }}>
                <strong>Connected ({testResult.latencyMs}ms)</strong> · Active Endpoint:{" "}
                <code>{testResult.activeEndpoint}</code> · {testResult.symbol}:{" "}
                <strong>${Number(testResult.priceUsd).toLocaleString()}</strong>
                {region.currency !== "USD" && ` (≈ ${formatLocalMoney(testResult.priceUsd)})`}
              </p>
            ) : (
              <p className="error-text" style={{ margin: 0 }}>
                Connection test failed: {testResult.error || "No endpoints reachable"}
              </p>
            )}
          </div>
        )}
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="label">Settings</p>
            <h2>Bot Configuration</h2>
          </div>
        </div>
        <form className="settings-grid" onSubmit={handleSave}>
          <label>Default World Region
            <select
              value={settings.region}
              onChange={(event) => {
                setSettings({ ...settings, region: event.target.value });
                selectRegion(event.target.value);
              }}
            >
              {regions.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.flag} {item.name} ({item.currency})
                </option>
              ))}
            </select>
          </label>
          <label>Default Symbol<input value={settings.symbol} onChange={(event) => setSettings({ ...settings, symbol: event.target.value.toUpperCase() })} /></label>
          <label>Default Interval
            <select value={settings.interval} onChange={(event) => setSettings({ ...settings, interval: event.target.value })}>
              {["1m", "5m", "15m", "1h", "4h"].map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
          <label>Risk Per Trade %<input type="number" step="0.1" value={settings.riskPerTrade} onChange={(event) => setSettings({ ...settings, riskPerTrade: Number(event.target.value) })} /></label>
          <label>Max Open Trades<input type="number" value={settings.maxOpenTrades} onChange={(event) => setSettings({ ...settings, maxOpenTrades: Number(event.target.value) })} /></label>
          <label className="checkbox-label"><input type="checkbox" checked={settings.isEnabled} onChange={(event) => setSettings({ ...settings, isEnabled: event.target.checked })} /> Generate live trading signals</label>
          <label className="checkbox-label"><input type="checkbox" checked={settings.paperTradingOnly} readOnly /> Practice mode only (virtual money)</label>
          <label className="checkbox-label"><input type="checkbox" checked={settings.aiExplanationEnabled} onChange={(event) => setSettings({ ...settings, aiExplanationEnabled: event.target.checked })} /> Enable Gemini AI explanations</label>
          <button type="submit" className="btn-primary">Save Preferences</button>
        </form>
        {message && <p className="success-text">{message}</p>}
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
            <button type="submit" className="btn-primary">Save Gemini Settings</button>
          </form>
        ) : (
          <p className="helper-text" style={{ marginTop: 12, marginBottom: 0 }}>
            Gemini AI is active for your account. Only Admins (Level 4+) can change the API key.
          </p>
        )}

        {aiMessage && <p className="success-text">{aiMessage}</p>}
        {aiError && <p className="error-text">{aiError}</p>}
      </section>
    </div>
  );
}

export default Settings;
