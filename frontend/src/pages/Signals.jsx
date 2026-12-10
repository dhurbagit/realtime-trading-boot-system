import { useEffect, useState } from "react";
import { analyzeSignal, getSignals } from "../api/signalApi";

function Signals() {
  const [signals, setSignals] = useState([]);
  const [explanations, setExplanations] = useState({});
  const [loadingId, setLoadingId] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    getSignals().then(setSignals).catch(() => setSignals([]));
  }, []);

  async function handleExplain(signalId) {
    setLoadingId(signalId);
    setError("");
    try {
      const data = await analyzeSignal(signalId);
      setExplanations((prev) => ({ ...prev, [signalId]: data }));
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    } finally {
      setLoadingId(null);
    }
  }

  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <p className="label">Signals</p>
          <h2>Latest Stored Signals</h2>
        </div>
      </div>
      {error && <p className="error-text">{error}</p>}
      <div className="table-list">
        {signals.map((signal) => (
          <div key={signal.id} className="signal-list-item">
            <article className="table-row">
              <strong>{signal.type}</strong>
              <span>{signal.symbol?.name || "BTCUSDT"} ({signal.interval})</span>
              <span>Entry {Number(signal.entryPrice).toFixed(2)}</span>
              <span>{signal.reason}</span>
              <button
                type="button"
                disabled={loadingId === signal.id}
                onClick={() => handleExplain(signal.id)}
              >
                {loadingId === signal.id ? "Explaining..." : "Explain AI"}
              </button>
            </article>
            {explanations[signal.id] && (
              <div className="ai-response-box">
                {explanations[signal.id].model && (
                  <span className="chat-model-tag">Gemini · {explanations[signal.id].model}</span>
                )}
                <p className="ai-text">{explanations[signal.id].response}</p>
              </div>
            )}
          </div>
        ))}
        {!signals.length && <p className="empty">No stored signals yet.</p>}
      </div>
    </section>
  );
}

export default Signals;
