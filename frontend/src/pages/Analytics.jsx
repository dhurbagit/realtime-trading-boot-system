import { useEffect, useState } from "react";
import { getTradeCoachReview } from "../api/aiApi";
import { getAnalyticsSummary } from "../api/analyticsApi";

function Analytics() {
  const [summary, setSummary] = useState(null);
  const [coach, setCoach] = useState(null);
  const [loadingCoach, setLoadingCoach] = useState(false);
  const [coachError, setCoachError] = useState("");

  useEffect(() => {
    getAnalyticsSummary().then(setSummary).catch(() => setSummary(null));
  }, []);

  async function handleCoachReview() {
    setLoadingCoach(true);
    setCoachError("");
    try {
      setCoach(await getTradeCoachReview());
    } catch (err) {
      setCoachError(err.response?.data?.message || err.message);
    } finally {
      setLoadingCoach(false);
    }
  }

  const cards = summary
    ? [
        ["Total Trades", summary.totalTrades],
        ["Open Trades", summary.openTrades],
        ["Closed Trades", summary.closedTrades],
        ["Win Rate", `${summary.winRate}%`],
        ["Total P/L", Number(summary.totalProfitLoss).toFixed(2)],
        ["Best Trade", Number(summary.bestTrade).toFixed(2)],
        ["Worst Trade", Number(summary.worstTrade).toFixed(2)],
        ["Avg R/R", summary.averageRiskReward],
        ["Signals Today", summary.signalsToday],
        ["Strongest Signal", summary.strongestLatestSignal?.type || "-"]
      ]
    : [];

  return (
    <div className="admin-stack">
      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="label">Analytics</p>
            <h2>Performance Summary</h2>
          </div>
          <button type="button" disabled={loadingCoach} onClick={handleCoachReview}>
            {loadingCoach ? "Reviewing with Gemini..." : "Ask Gemini Coach"}
          </button>
        </div>
        <div className="analytics-grid">
          {cards.map(([label, value]) => (
            <div className="metric-card" key={label}>
              <span>{label}</span>
              <strong>{value}</strong>
            </div>
          ))}
        </div>
      </section>

      {(coach || coachError) && (
        <section className="panel">
          <div className="panel-header">
            <div>
              <p className="label">Gemini Performance Coach</p>
              <h2>Personalized Trading Feedback</h2>
            </div>
            {coach?.model && <span className="chat-model-tag">{coach.model}</span>}
          </div>
          {coachError && <p className="error-text">{coachError}</p>}
          {coach && <p className="ai-text">{coach.review}</p>}
        </section>
      )}
    </div>
  );
}

export default Analytics;
