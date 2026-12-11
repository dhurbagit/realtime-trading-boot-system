import { useEffect, useState } from "react";
import { chatWithAi, getAiStatus } from "../api/aiApi";
import { getMarketOptions } from "../api/marketApi";
import TradeActionBar from "../components/TradeActionBar.jsx";
import { useRegion } from "../context/RegionContext.jsx";

const QUICK_PROMPTS = [
  "Am I good to buy right now?",
  "Should I sell right now?",
  "How does the current market look right now? Explain simply.",
  "Explain the latest trading signal and whether risk-reward looks good.",
  "Review my paper trading balance and open/closed trades."
];

function AiAssistant({ user }) {
  const { region, regionCode } = useRegion();
  const [symbol, setSymbol] = useState("BTCUSDT");
  const [interval, setIntervalValue] = useState("1m");
  const [options, setOptions] = useState({
    symbols: ["BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT", "XRPUSDT"],
    intervals: ["1m", "5m", "15m", "1h", "4h"]
  });
  const [status, setStatus] = useState(null);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [previousInteractionId, setPreviousInteractionId] = useState(null);
  const [contextSummary, setContextSummary] = useState(null);
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      text: `Hi ${user?.name || "Trader"}! I am CandleMind AI, connected to your live market candles, technical indicators, signals, and paper-trading account. Ask me anything about ${"BTCUSDT"} or pick a quick question below.`,
      model: null
    }
  ]);

  useEffect(() => {
    getAiStatus().then(setStatus).catch(() => null);
    getMarketOptions().then(setOptions).catch(() => null);
  }, []);

  async function sendMessage(textToSend) {
    const trimmed = String(textToSend || "").trim();
    if (!trimmed || loading) return;

    setError("");
    setInput("");
    setMessages((prev) => [...prev, { role: "user", text: trimmed }]);
    setLoading(true);

    try {
      const data = await chatWithAi({
        message: trimmed,
        previousInteractionId,
        symbol,
        interval,
        region: regionCode
      });
      setPreviousInteractionId(data.interactionId || null);
      setContextSummary(data.contextSummary || null);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: data.reply,
          model: data.model,
          tradeAction: data.tradeAction || null
        }
      ]);
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    sendMessage(input);
  }

  function handleReset() {
    setPreviousInteractionId(null);
    setError("");
    setMessages([
      {
        role: "assistant",
        text: `Started a fresh chat focused on ${symbol} (${interval}). How can I help you plan your next paper trade?`,
        model: null
      }
    ]);
  }

  return (
    <section className="panel ai-shell">
      <div className="panel-header">
        <div>
          <p className="label">Gemini AI Trading Assistant</p>
          <h2>Ask About Markets, Signals &amp; Risk</h2>
        </div>
        <div className="ai-header-meta">
          <span className={`status ${status?.configured ? "online" : "offline"}`}>
            {status?.configured ? `AI Ready · ${status.primaryModel}` : "AI Not Connected"}
          </span>
          <button type="button" className="btn-sm" onClick={handleReset}>
            Start Fresh Chat
          </button>
        </div>
      </div>

      <div className="ai-context-bar">
        <label>
          Market Context
          <select value={symbol} onChange={(e) => setSymbol(e.target.value)}>
            {options.symbols.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
        <label>
          Timeframe
          <select value={interval} onChange={(e) => setIntervalValue(e.target.value)}>
            {options.intervals.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
        <div className="ai-pills">
          <span className="role-badge">
            {region.flag} {region.shortName} · {region.currency} · {region.timezone}
          </span>
          {contextSummary?.price !== null && contextSummary?.price !== undefined && (
            <span className="role-badge">
              {contextSummary.symbol}: ${Number(contextSummary.price).toFixed(2)}
            </span>
          )}
          {contextSummary?.balance !== null && contextSummary?.balance !== undefined && (
            <span className="role-badge">
              Paper Balance: ${Number(contextSummary.balance).toFixed(2)}
            </span>
          )}
          {contextSummary && <span className="role-badge">Open Trades: {contextSummary.openTrades}</span>}
        </div>
      </div>

      <div className="quick-prompts">
        {QUICK_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            className="chip-btn"
            disabled={loading}
            onClick={() => sendMessage(prompt)}
          >
            {prompt}
          </button>
        ))}
      </div>

      <div className="chat-feed">
        {messages.map((msg, index) => (
          <article key={index} className={`chat-bubble ${msg.role}`}>
            <div className="chat-bubble-meta">
              <strong>{msg.role === "user" ? user?.name || "You" : "CandleMind AI"}</strong>
              {msg.model && <span className="chat-model-tag">{msg.model}</span>}
            </div>
            <p className="ai-text">{msg.text}</p>
            {msg.role === "assistant" && msg.tradeAction && (
              <TradeActionBar action={msg.tradeAction} />
            )}
          </article>
        ))}
        {loading && (
          <article className="chat-bubble assistant">
            <strong>CandleMind AI</strong>
            <p className="ai-text">Analyzing live candles, indicators, and your paper account...</p>
          </article>
        )}
      </div>

      {error && <p className="error-text">{error}</p>}

      <form className="chat-input-row" onSubmit={handleSubmit}>
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={`Ask Gemini anything about ${symbol} (${interval}), signals, risk, or your paper trades...`}
          disabled={loading}
        />
        <button type="submit" className="btn-primary" disabled={loading || !input.trim()}>
          {loading ? "Thinking..." : "Send Message"}
        </button>
      </form>
    </section>
  );
}

export default AiAssistant;
