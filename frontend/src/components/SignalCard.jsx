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
      setError(err.response?.data?.message || "Could not get an AI explanation right now.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <p className="label">Trading Signal</p>
          <h2 className={`signal-type ${type.toLowerCase()}`}>
            {type === "BUY" ? "Buy Signal" : type === "SELL" ? "Sell Signal" : "Hold / Wait"}
          </h2>
        </div>
        <span className="role-badge">{signal?.strength || "WEAK"} Strength</span>
      </div>

      <div className="signal-grid">
        <div className="signal-grid-item">
          <span>Confidence</span>
          <strong>{signal?.confidence ?? 0}%</strong>
        </div>
        <div className="signal-grid-item">
          <span>Entry Price</span>
          <strong>{signal?.entryPrice ? `$${Number(signal.entryPrice).toFixed(2)}` : "-"}</strong>
        </div>
        <div className="signal-grid-item">
          <span>Stop Loss</span>
          <strong className="down-text">{signal?.stopLoss ? `$${Number(signal.stopLoss).toFixed(2)}` : "-"}</strong>
        </div>
        <div className="signal-grid-item">
          <span>Take Profit</span>
          <strong className="up-text">{signal?.takeProfit ? `$${Number(signal.takeProfit).toFixed(2)}` : "-"}</strong>
        </div>
        <div className="signal-grid-item">
          <span>Risk / Reward</span>
          <strong>{signal?.riskReward ? `1 : ${signal.riskReward}` : "-"}</strong>
        </div>
        <div className="signal-grid-item">
          <span>Suggested Size</span>
          <strong>{signal?.suggestedPositionSize ? Number(signal.suggestedPositionSize).toFixed(4) : "-"}</strong>
        </div>
      </div>

      <p className="reason" style={{ marginBottom: 12 }}>
        {signal?.reason || "Watching live candles — a Buy or Sell signal appears once trend and momentum align."}
      </p>

      {signal?.id && (
        <button className="btn-primary" disabled={loading} onClick={handleAnalyze} type="button">
          {loading ? "Asking Gemini AI..." : "Explain Signal with AI"}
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
