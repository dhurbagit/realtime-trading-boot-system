import { useEffect, useState } from "react";
import { getAnalyticsSummary } from "../api/analyticsApi";

function Analytics() {
  const [summary, setSummary] = useState(null);

  useEffect(() => {
    getAnalyticsSummary().then(setSummary).catch(() => setSummary(null));
  }, []);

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
    <section className="panel">
      <div className="panel-header">
        <div>
          <p className="label">Analytics</p>
          <h2>Performance Summary</h2>
        </div>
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
  );
}

export default Analytics;
