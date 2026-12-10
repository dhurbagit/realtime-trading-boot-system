import { useState } from "react";
import { getBacktestReview } from "../api/aiApi";
import { runBacktest } from "../api/backtestApi";

function Backtesting() {
  const [form, setForm] = useState({ symbol: "BTCUSDT", interval: "1m", limit: 500, strategy: "advanced-ema-rsi-macd" });
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [aiReview, setAiReview] = useState(null);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewError, setReviewError] = useState("");

  async function handleRun(event) {
    event.preventDefault();
    setLoading(true);
    setAiReview(null);
    setReviewError("");
    try {
      setResult(await runBacktest(form));
    } finally {
      setLoading(false);
    }
  }

  async function handleExplainBacktest() {
    if (!result) return;
    setReviewLoading(true);
    setReviewError("");
    try {
      setAiReview(await getBacktestReview({ result, params: form }));
    } catch (err) {
      setReviewError(err.response?.data?.message || err.message);
    } finally {
      setReviewLoading(false);
    }
  }

  return (
    <div className="admin-stack">
      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="label">Backtesting</p>
            <h2>Strategy Simulator</h2>
          </div>
          {result && (
            <button type="button" disabled={reviewLoading} onClick={handleExplainBacktest}>
              {reviewLoading ? "Analyzing with Gemini..." : "Explain Backtest with Gemini"}
            </button>
          )}
        </div>
        <form className="settings-grid" onSubmit={handleRun}>
          <input value={form.symbol} onChange={(event) => setForm({ ...form, symbol: event.target.value.toUpperCase() })} />
          <select value={form.interval} onChange={(event) => setForm({ ...form, interval: event.target.value })}>
            {["1m", "5m", "15m", "1h", "4h"].map((interval) => <option key={interval}>{interval}</option>)}
          </select>
          <input type="number" min="100" max="1000" value={form.limit} onChange={(event) => setForm({ ...form, limit: Number(event.target.value) })} />
          <button disabled={loading} type="submit">{loading ? "Running..." : "Run Backtest"}</button>
        </form>
        {result && (
          <div className="analytics-grid" style={{ marginTop: 16 }}>
            <div className="metric-card"><span>Total Trades</span><strong>{result.totalTrades}</strong></div>
            <div className="metric-card"><span>Win Rate</span><strong>{result.winRate}%</strong></div>
            <div className="metric-card"><span>P/L</span><strong>{result.profitLoss}</strong></div>
            <div className="metric-card"><span>Max Drawdown</span><strong>{result.maxDrawdown}</strong></div>
            <div className="metric-card"><span>Avg Profit</span><strong>{result.averageProfit}</strong></div>
            <div className="metric-card"><span>Avg Loss</span><strong>{result.averageLoss}</strong></div>
          </div>
        )}
      </section>

      {(aiReview || reviewError) && (
        <section className="panel">
          <div className="panel-header">
            <div>
              <p className="label">Gemini Strategy Review</p>
              <h2>Backtest Insights</h2>
            </div>
            {aiReview?.model && <span className="chat-model-tag">{aiReview.model}</span>}
          </div>
          {reviewError && <p className="error-text">{reviewError}</p>}
          {aiReview && <p className="ai-text">{aiReview.review}</p>}
        </section>
      )}
    </div>
  );
}

export default Backtesting;
