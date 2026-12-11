import { Fragment, useEffect, useState } from "react";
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
      setError(err.response?.data?.message || "Could not explain this signal right now.");
    } finally {
      setLoadingId(null);
    }
  }

  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <p className="label">Live Signal History</p>
          <h2>Recent Trading Signals ({signals.length})</h2>
        </div>
      </div>
      <p className="helper-text">
        Signals are generated automatically from live candles and indicators. Click "Explain with AI" on any signal for a plain-English breakdown.
      </p>
      {error && <p className="error-text">{error}</p>}

      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Signal</th>
              <th>Market</th>
              <th>Entry Price</th>
              <th>Confidence</th>
              <th>Reason</th>
              <th>AI Explanation</th>
            </tr>
          </thead>
          <tbody>
            {signals.map((signal) => (
              <Fragment key={signal.id}>
                <tr>
                  <td>
                    <span
                      className={`rating-badge ${
                        signal.type === "BUY" ? "buy" : signal.type === "SELL" ? "sell" : "neutral"
                      }`}
                    >
                      {signal.type}
                    </span>
                  </td>
                  <td>
                    <strong>{signal.symbol?.name || "BTCUSDT"}</strong> ({signal.interval})
                  </td>
                  <td>${Number(signal.entryPrice).toFixed(2)}</td>
                  <td>{signal.confidence ?? 0}%</td>
                  <td className="cell-wrap">{signal.reason}</td>
                  <td>
                    <button
                      type="button"
                      className="btn-sm btn-primary"
                      disabled={loadingId === signal.id}
                      onClick={() => handleExplain(signal.id)}
                    >
                      {loadingId === signal.id ? "Explaining..." : "Explain with AI"}
                    </button>
                  </td>
                </tr>
                {explanations[signal.id] && (
                  <tr>
                    <td colSpan={6}>
                      <div className="ai-response-box" style={{ marginTop: 0 }}>
                        {explanations[signal.id].model && (
                          <span className="chat-model-tag">Gemini · {explanations[signal.id].model}</span>
                        )}
                        <p className="ai-text">{explanations[signal.id].response}</p>
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
        {!signals.length && <p className="empty" style={{ marginTop: 12 }}>No signals recorded yet — live candles are being analyzed.</p>}
      </div>
    </section>
  );
}

export default Signals;
