import { useState } from "react";
import { analyzeSignal } from "../api/signalApi";

function SignalCard({ signal }) {
  const type = signal?.type || "HOLD";
  const [analysis, setAnalysis] = useState(null);
  const [loading, setLoading] = useState(false);

  async function handleAnalyze() {
    if (!signal?.id) return;
    setLoading(true);
    try {
      setAnalysis(await analyzeSignal(signal.id));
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
          {loading ? "Explaining..." : "Explain with AI"}
        </button>
      )}
      {analysis && <p className="reason">{analysis.response}</p>}
    </section>
  );
}

export default SignalCard;
