import { useEffect, useState } from "react";
import { getBacktestReview } from "../api/aiApi";
import {
  deletePineScript,
  generatePineWithAi,
  getBacktestRuns,
  getPineScripts,
  runPineBacktest,
  savePineScript
} from "../api/tradingviewApi";

const PINE_TEMPLATES = {
  emaCrossover: {
    name: "EMA 20/50 Trend Crossover",
    code: `//@version=5
strategy("EMA 20/50 Trend Strategy", overlay=true)
fast = input.int(20, "Fast EMA")
slow = input.int(50, "Slow EMA")
stopLossPct = input.float(1.0, "Stop Loss %")
takeProfitPct = input.float(2.0, "Take Profit %")

emaFast = ta.ema(close, fast)
emaSlow = ta.ema(close, slow)

if (ta.crossover(emaFast, emaSlow))
    strategy.entry("Long", strategy.long)
if (ta.crossunder(emaFast, emaSlow))
    strategy.entry("Short", strategy.short)`
  },
  rsiReversion: {
    name: "RSI 14 Mean Reversion",
    code: `//@version=5
strategy("RSI 14 Mean Reversion", overlay=false)
fast = input.int(20, "Trend EMA")
rsiVal = ta.rsi(close, 14)
rsiOversold = input.int(35, "Oversold")
rsiOverbought = input.int(65, "Overbought")
stopLossPct = input.float(0.8, "Stop Loss %")
takeProfitPct = input.float(1.8, "Take Profit %")

if (rsiVal <= rsiOversold)
    strategy.entry("Long", strategy.long)
if (rsiVal >= rsiOverbought)
    strategy.entry("Short", strategy.short)`
  },
  macdMomentum: {
    name: "MACD Momentum Strategy",
    code: `//@version=5
strategy("MACD Momentum", overlay=true)
fast = input.int(20, "EMA Filter")
[macdLine, signalLine, hist] = ta.macd(close, 12, 26, 9)
stopLossPct = input.float(1.2, "Stop Loss %")
takeProfitPct = input.float(2.4, "Take Profit %")

if (hist > 0 and close > ta.ema(close, fast))
    strategy.entry("Long", strategy.long)
if (hist < 0 and close < ta.ema(close, fast))
    strategy.entry("Short", strategy.short)`
  },
  bollingerBreakout: {
    name: "Bollinger Band Reversal",
    code: `//@version=5
strategy("Bollinger Band Strategy", overlay=true)
[middle, upper, lower] = ta.bb(close, 20, 2.0)
stopLossPct = input.float(1.0, "Stop Loss %")
takeProfitPct = input.float(2.2, "Take Profit %")

if (close <= lower)
    strategy.entry("Long", strategy.long)
if (close >= upper)
    strategy.entry("Short", strategy.short)`
  }
};

function Backtesting() {
  const [form, setForm] = useState({
    id: null,
    name: PINE_TEMPLATES.emaCrossover.name,
    description: "Tests custom Pine Script logic on real stored PostgreSQL market candles.",
    symbol: "BTCUSDT",
    interval: "1m",
    limit: 500,
    code: PINE_TEMPLATES.emaCrossover.code
  });
  const [savedScripts, setSavedScripts] = useState([]);
  const [pastRuns, setPastRuns] = useState([]);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const [aiPrompt, setAiPrompt] = useState("");
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiReview, setAiReview] = useState(null);
  const [reviewLoading, setReviewLoading] = useState(false);

  async function loadStudioData() {
    const [scripts, runs] = await Promise.all([
      getPineScripts().catch(() => []),
      getBacktestRuns().catch(() => [])
    ]);
    setSavedScripts(scripts);
    setPastRuns(runs);
  }

  useEffect(() => {
    loadStudioData();
  }, []);

  async function handleRun(event) {
    event.preventDefault();
    setLoading(true);
    setErrorMsg("");
    setStatusMsg("");
    setAiReview(null);
    try {
      const data = await runPineBacktest({
        pineScriptId: form.id,
        name: form.name,
        code: form.code,
        symbol: form.symbol,
        interval: form.interval,
        limit: form.limit
      });
      setResult(data);
      setStatusMsg(`Backtest #${data.runId} saved to PostgreSQL (${data.candlesTested} live candles tested).`);
      loadStudioData();
    } catch (err) {
      setErrorMsg(err.response?.data?.message || err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveScript() {
    setErrorMsg("");
    setStatusMsg("");
    try {
      const saved = await savePineScript({
        id: form.id,
        name: form.name,
        description: form.description,
        code: form.code,
        symbol: form.symbol,
        interval: form.interval
      });
      setForm((prev) => ({ ...prev, id: saved.id }));
      setStatusMsg(`Saved Pine Script "${saved.name}" to PostgreSQL.`);
      loadStudioData();
    } catch (err) {
      setErrorMsg(err.response?.data?.message || err.message);
    }
  }

  async function handleDeleteScript(id) {
    try {
      await deletePineScript(id);
      if (form.id === id) setForm((prev) => ({ ...prev, id: null }));
      loadStudioData();
    } catch (err) {
      setErrorMsg(err.response?.data?.message || err.message);
    }
  }

  async function handleGeneratePine() {
    if (!aiPrompt.trim()) return;
    setAiGenerating(true);
    setErrorMsg("");
    try {
      const data = await generatePineWithAi({
        prompt: aiPrompt,
        symbol: form.symbol,
        interval: form.interval
      });
      setForm((prev) => ({
        ...prev,
        id: null,
        name: `Gemini Pine: ${aiPrompt.slice(0, 32)}`,
        code: data.code
      }));
      setStatusMsg(`Generated Pine Script v5 with Gemini (${data.model}).`);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || err.message);
    } finally {
      setAiGenerating(false);
    }
  }

  async function handleExplainBacktest() {
    if (!result) return;
    setReviewLoading(true);
    try {
      setAiReview(await getBacktestReview({ result, params: form }));
    } catch (err) {
      setErrorMsg(err.response?.data?.message || err.message);
    } finally {
      setReviewLoading(false);
    }
  }

  return (
    <div className="admin-stack">
      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="label">Strategy Lab · Pine Script &amp; Backtesting</p>
            <h2>Build &amp; Test Trading Strategies</h2>
          </div>
          <div className="ai-header-meta">
            <button type="button" onClick={handleSaveScript}>
              Save Strategy
            </button>
            {result && (
              <button type="button" className="btn-primary" disabled={reviewLoading} onClick={handleExplainBacktest}>
                {reviewLoading ? "Reviewing..." : "Explain Results with AI"}
              </button>
            )}
          </div>
        </div>
        <p className="helper-text">
          Pick a starter template, write TradingView Pine Script v5, or ask Gemini AI to write one — then test it against real saved market history.
        </p>

        <div className="quick-prompts" style={{ marginBottom: 14 }}>
          {Object.entries(PINE_TEMPLATES).map(([key, tpl]) => (
            <button
              key={key}
              type="button"
              className="chip-btn"
              onClick={() => setForm((prev) => ({ ...prev, id: null, name: tpl.name, code: tpl.code }))}
            >
              Template: {tpl.name}
            </button>
          ))}
        </div>

        <div className="chat-input-row" style={{ marginBottom: 14 }}>
          <input
            value={aiPrompt}
            onChange={(e) => setAiPrompt(e.target.value)}
            placeholder="Ask Gemini AI to write a Pine Script strategy (e.g. 'RSI oversold below 30 with EMA 20 trend and 1.5% stop loss')..."
          />
          <button type="button" className="btn-primary" disabled={aiGenerating || !aiPrompt.trim()} onClick={handleGeneratePine}>
            {aiGenerating ? "Writing Strategy..." : "Write with AI"}
          </button>
        </div>

        <form className="pine-form" onSubmit={handleRun}>
          <div className="pine-meta-row">
            <label>
              Strategy Name
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </label>
            <label>
              Symbol
              <select value={form.symbol} onChange={(e) => setForm({ ...form, symbol: e.target.value })}>
                {["BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT", "XRPUSDT"].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label>
              Interval
              <select value={form.interval} onChange={(e) => setForm({ ...form, interval: e.target.value })}>
                {["1m", "5m", "15m", "1h"].map((i) => (
                  <option key={i}>{i}</option>
                ))}
              </select>
            </label>
            <label>
              Candles (Live DB)
              <input
                type="number"
                min="60"
                max="1000"
                value={form.limit}
                onChange={(e) => setForm({ ...form, limit: Number(e.target.value) })}
              />
            </label>
          </div>

          <label className="pine-editor-label">
            Pine Script v5 Strategy Code
            <textarea
              className="pine-editor"
              rows={12}
              spellCheck={false}
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value })}
            />
          </label>

          <button className="btn-primary" disabled={loading} type="submit">
            {loading ? "Running Backtest..." : "Run Backtest on Live History"}
          </button>
        </form>

        {statusMsg && <p className="success-text">{statusMsg}</p>}
        {errorMsg && <p className="error-text">{errorMsg}</p>}

        {result && (
          <>
            <div className="analytics-grid" style={{ marginTop: 16 }}>
              <div className="metric-card"><span>Candles Tested</span><strong>{result.candlesTested}</strong></div>
              <div className="metric-card"><span>Total Trades</span><strong>{result.totalTrades}</strong></div>
              <div className="metric-card"><span>Win Rate</span><strong>{result.winRate}%</strong></div>
              <div className="metric-card"><span>Net P/L</span><strong>${result.profitLoss}</strong></div>
              <div className="metric-card"><span>Final Equity</span><strong>${result.finalEquity}</strong></div>
              <div className="metric-card"><span>Max Drawdown</span><strong>${result.maxDrawdown}</strong></div>
              <div className="metric-card"><span>Avg Profit</span><strong>${result.averageProfit}</strong></div>
              <div className="metric-card"><span>Avg Loss</span><strong>${result.averageLoss}</strong></div>
            </div>
            <p className="reason" style={{ marginTop: 10 }}>
              Parsed Pine Inputs: Fast EMA {result.parsedParameters.fastEma} · Slow EMA {result.parsedParameters.slowEma} · SL {result.parsedParameters.stopLossPct}% · TP {result.parsedParameters.takeProfitPct}%
            </p>
          </>
        )}
      </section>

      {aiReview && (
        <section className="panel">
          <div className="panel-header">
            <div>
              <p className="label">Gemini Strategy Review</p>
              <h2>Backtest Insights</h2>
            </div>
            {aiReview.model && <span className="chat-model-tag">{aiReview.model}</span>}
          </div>
          <p className="ai-text">{aiReview.review}</p>
        </section>
      )}

      <div className="dashboard-lower-grid">
        <section className="panel">
          <div className="panel-header">
            <div>
              <p className="label">Saved Library</p>
              <h2>Stored Pine Scripts ({savedScripts.length})</h2>
            </div>
          </div>
          <div className="table-list">
            {savedScripts.map((script) => (
              <article key={script.id} className="trade-row">
                <div>
                  <strong>{script.name}</strong>
                  <span>{script.symbol} · {script.interval} · by {script.user?.name || "Trader"}</span>
                </div>
                <div className="ai-header-meta">
                  <button
                    type="button"
                    onClick={() =>
                      setForm({
                        id: script.id,
                        name: script.name,
                        description: script.description || "",
                        symbol: script.symbol,
                        interval: script.interval,
                        limit: 500,
                        code: script.code
                      })
                    }
                  >
                    Load
                  </button>
                  <button type="button" onClick={() => handleDeleteScript(script.id)}>
                    Delete
                  </button>
                </div>
              </article>
            ))}
            {!savedScripts.length && <p className="empty">No custom Pine Scripts saved yet. Click "Save Script to DB" above.</p>}
          </div>
        </section>

        <section className="panel">
          <div className="panel-header">
            <div>
              <p className="label">Market Study Archive</p>
              <h2>Saved Backtest Runs ({pastRuns.length})</h2>
            </div>
          </div>
          <div className="table-list">
            {pastRuns.map((run) => (
              <article key={run.id} className="trade-row">
                <div>
                  <strong>{run.strategy}</strong>
                  <span>{run.symbol} ({run.interval}) · {run.candlesTested} candles · {run.totalTrades} trades</span>
                </div>
                <div>
                  <strong>Win {Number(run.winRate).toFixed(1)}%</strong>
                  <span>P/L ${Number(run.profitLoss).toFixed(2)}</span>
                </div>
              </article>
            ))}
            {!pastRuns.length && <p className="empty">Run a Pine Script backtest to build your study archive.</p>}
          </div>
        </section>
      </div>
    </div>
  );
}

export default Backtesting;
