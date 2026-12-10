import { useEffect, useState } from "react";
import { analyzeSignal } from "../api/signalApi";

function SignalCard({ signal }) {
  const type = signal?.type || "HOLD";
  const [analysis, setAnalysis] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setAnalysis(null);
    setError("");
  }, [signal?.id]);

  async function handleAnalyze() {
    if (!signal?.id) return;
    setLoading(true);
    setError("");
    try {
      setAnalysis(await analyzeSignal(signal.id));
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="panel signal-panel">
      <div className="panel-header">
        <div>
          <p className="label">Latest Signal</p>
          <h2 className={`signal-type ${type.toLowerCase()}`}>{type}</h2>
        </div>
        <span>{signal?.strength || "WEAK"}</span>
      </div>
      <div className="signal-grid">
        <span>Confidence</span>
        <strong>{signal?.confidence ?? 0}%</strong>
        <span>Entry</span>
        <strong>{signal?.entryPrice ? Number(signal.entryPrice).toFixed(2) : "-"}</strong>
        <span>Stop Loss</span>
        <strong>{signal?.stopLoss ? Number(signal.stopLoss).toFixed(2) : "-"}</strong>
        <span>Take Profit</span>
        <strong>{signal?.takeProfit ? Number(signal.takeProfit).toFixed(2) : "-"}</strong>
        <span>Risk Reward</span>
        <strong>{signal?.riskReward || "-"}</strong>
        <span>Size</span>
        <strong>{signal?.suggestedPositionSize ? Number(signal.suggestedPositionSize).toFixed(6) : "-"}</strong>
      </div>
      <p className="reason">{signal?.reason || "Waiting for closed candles and indicator history."}</p>
      {signal?.id && (
        <button disabled={loading} onClick={handleAnalyze} type="button">
          {loading ? "Asking Gemini AI..." : "Explain with Gemini AI"}
        </button>
      )}
      {error && <p className="error-text">{error}</p>}
      {analysis && (
        <div className="ai-response-box">
          {analysis.model && <span className="chat-model-tag">Gemini · {analysis.model}</span>}
          <p className="ai-text">{analysis.response}</p>
        </div>
      )}
    </section>
  );
}

export default SignalCard;
