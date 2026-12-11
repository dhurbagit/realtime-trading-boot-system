import { useEffect, useState } from "react";
import {
  addIdeaComment,
  createIdea,
  critiqueIdeaWithAi,
  getIdeas,
  getScreener,
  likeIdea
} from "../api/tradingviewApi";
import { useRegion } from "../context/RegionContext.jsx";

function Community() {
  const { formatRegionTime } = useRegion();
  const [ideas, setIdeas] = useState([]);
  const [filterSymbol, setFilterSymbol] = useState("");
  const [filterBias, setFilterBias] = useState("");
  const [livePrices, setLivePrices] = useState({});

  const [form, setForm] = useState({
    symbol: "BTCUSDT",
    interval: "1h",
    bias: "LONG",
    title: "",
    analysis: "",
    entryPrice: "",
    stopLoss: "",
    takeProfit: ""
  });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [commentInputs, setCommentInputs] = useState({});
  const [aiCritiques, setAiCritiques] = useState({});
  const [critiqueLoadingId, setCritiqueLoadingId] = useState(null);

  async function loadIdeas() {
    const params = {};
    if (filterSymbol) params.symbol = filterSymbol;
    if (filterBias) params.bias = filterBias;
    setIdeas(await getIdeas(params).catch(() => []));
  }

  useEffect(() => {
    loadIdeas();
  }, [filterSymbol, filterBias]);

  useEffect(() => {
    getScreener()
      .then((data) => {
        const map = {};
        (data.rows || []).forEach((r) => {
          map[r.symbol] = r.price;
        });
        setLivePrices(map);
      })
      .catch(() => null);
  }, []);

  function fillLivePrice() {
    const current = livePrices[form.symbol];
    if (!current) return;
    const isLong = form.bias !== "SHORT";
    setForm((prev) => ({
      ...prev,
      entryPrice: Number(current).toFixed(2),
      stopLoss: Number(isLong ? current * 0.99 : current * 1.01).toFixed(2),
      takeProfit: Number(isLong ? current * 1.02 : current * 0.98).toFixed(2)
    }));
  }

  async function handlePublish(event) {
    event.preventDefault();
    setMessage("");
    setError("");
    try {
      await createIdea(form);
      setForm((prev) => ({ ...prev, title: "", analysis: "", entryPrice: "", stopLoss: "", takeProfit: "" }));
      setMessage("Trading idea published to Community DB!");
      loadIdeas();
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    }
  }

  async function handleLike(id) {
    await likeIdea(id);
    setIdeas((prev) => prev.map((item) => (item.id === id ? { ...item, likesCount: item.likesCount + 1 } : item)));
  }

  async function handleAddComment(ideaId) {
    const text = (commentInputs[ideaId] || "").trim();
    if (!text) return;
    const comment = await addIdeaComment(ideaId, text);
    setCommentInputs((prev) => ({ ...prev, [ideaId]: "" }));
    setIdeas((prev) =>
      prev.map((item) =>
        item.id === ideaId ? { ...item, comments: [...(item.comments || []), comment] } : item
      )
    );
  }

  async function handleCritique(ideaId) {
    setCritiqueLoadingId(ideaId);
    try {
      const data = await critiqueIdeaWithAi(ideaId);
      setAiCritiques((prev) => ({ ...prev, [ideaId]: data }));
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    } finally {
      setCritiqueLoadingId(null);
    }
  }

  return (
    <div className="admin-stack">
      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="label">Trader Community</p>
            <h2>Share a Trading Idea</h2>
          </div>
          <button type="button" onClick={fillLivePrice}>
            Use Live {form.symbol} Prices
          </button>
        </div>
        <p className="helper-text">
          Post your chart analysis, entry and target levels, discuss setups with other traders, or ask Gemini AI for feedback.
        </p>

        <form className="pine-form" onSubmit={handlePublish}>
          <div className="pine-meta-row">
            <label>
              Symbol
              <select value={form.symbol} onChange={(e) => setForm({ ...form, symbol: e.target.value })}>
                {["BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT", "XRPUSDT"].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label>
              Timeframe
              <select value={form.interval} onChange={(e) => setForm({ ...form, interval: e.target.value })}>
                {["1m", "5m", "15m", "1h", "4h"].map((i) => (
                  <option key={i}>{i}</option>
                ))}
              </select>
            </label>
            <label>
              Market Bias
              <select value={form.bias} onChange={(e) => setForm({ ...form, bias: e.target.value })}>
                <option value="LONG">LONG (Bullish)</option>
                <option value="SHORT">SHORT (Bearish)</option>
                <option value="NEUTRAL">NEUTRAL (Watch)</option>
              </select>
            </label>
            <label>
              Entry / SL / TP
              <div className="triple-input">
                <input
                  placeholder="Entry"
                  type="number"
                  step="any"
                  value={form.entryPrice}
                  onChange={(e) => setForm({ ...form, entryPrice: e.target.value })}
                />
                <input
                  placeholder="SL"
                  type="number"
                  step="any"
                  value={form.stopLoss}
                  onChange={(e) => setForm({ ...form, stopLoss: e.target.value })}
                />
                <input
                  placeholder="TP"
                  type="number"
                  step="any"
                  value={form.takeProfit}
                  onChange={(e) => setForm({ ...form, takeProfit: e.target.value })}
                />
              </div>
            </label>
          </div>

          <input
            required
            placeholder="Idea headline (e.g. BTCUSDT breakout above EMA50 on strong volume)"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
          />
          <textarea
            className="idea-textarea"
            rows={3}
            required
            placeholder="Share your chart setup, key indicator confluence, and invalidation level..."
            value={form.analysis}
            onChange={(e) => setForm({ ...form, analysis: e.target.value })}
          />
          <button type="submit" className="btn-primary">Publish Idea</button>
        </form>

        {message && <p className="success-text">{message}</p>}
        {error && <p className="error-text">{error}</p>}
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="label">Trader Discussions</p>
            <h2>Community Ideas Feed ({ideas.length})</h2>
          </div>
          <div className="ai-header-meta">
            <select value={filterSymbol} onChange={(e) => setFilterSymbol(e.target.value)}>
              <option value="">All Symbols</option>
              {["BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT", "XRPUSDT"].map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <select value={filterBias} onChange={(e) => setFilterBias(e.target.value)}>
              <option value="">All Biases</option>
              <option value="LONG">LONG</option>
              <option value="SHORT">SHORT</option>
              <option value="NEUTRAL">NEUTRAL</option>
            </select>
          </div>
        </div>

        <div className="admin-stack">
          {ideas.map((idea) => (
            <article key={idea.id} className="idea-card">
              <div className="panel-header" style={{ marginBottom: 8 }}>
                <div>
                  <div className="chart-heading-row">
                    <span className={`candle-mood-badge ${idea.bias === "SHORT" ? "down" : "up"}`}>
                      {idea.bias}
                    </span>
                    <strong>
                      {idea.symbol?.name} · {idea.interval}
                    </strong>
                    <span className="role-badge">
                      {idea.user ? `${idea.user.name} (L${idea.user.level})` : "Trader"}
                    </span>
                    <span className="region-note">{formatRegionTime(idea.createdAt)}</span>
                  </div>
                  <h3 style={{ margin: "8px 0 4px" }}>{idea.title}</h3>
                </div>
                <div className="ai-header-meta">
                  <button type="button" className="btn-sm" onClick={() => handleLike(idea.id)}>
                    ▲ {idea.likesCount}
                  </button>
                  <button
                    type="button"
                    className="btn-sm btn-primary"
                    disabled={critiqueLoadingId === idea.id}
                    onClick={() => handleCritique(idea.id)}
                  >
                    {critiqueLoadingId === idea.id ? "Reviewing..." : "Ask AI to Review"}
                  </button>
                </div>
              </div>

              {(idea.entryPrice || idea.stopLoss || idea.takeProfit) && (
                <div className="ohlc-legend" style={{ marginBottom: 8 }}>
                  <span><strong>Entry:</strong> {idea.entryPrice ? Number(idea.entryPrice).toFixed(2) : "-"}</span>
                  <span className="down-text"><strong>SL:</strong> {idea.stopLoss ? Number(idea.stopLoss).toFixed(2) : "-"}</span>
                  <span className="up-text"><strong>TP:</strong> {idea.takeProfit ? Number(idea.takeProfit).toFixed(2) : "-"}</span>
                </div>
              )}

              <p className="ai-text">{idea.analysis}</p>

              {aiCritiques[idea.id] && (
                <div className="ai-response-box">
                  <span className="chat-model-tag">Gemini · {aiCritiques[idea.id].model}</span>
                  <p className="ai-text">{aiCritiques[idea.id].critique}</p>
                </div>
              )}

              <div className="idea-comments">
                {(idea.comments || []).map((c) => (
                  <p key={c.id} className="idea-comment">
                    <strong>{c.user?.name || "Trader"}:</strong> {c.content}
                  </p>
                ))}
                <div className="chat-input-row">
                  <input
                    placeholder="Join the discussion..."
                    value={commentInputs[idea.id] || ""}
                    onChange={(e) => setCommentInputs((prev) => ({ ...prev, [idea.id]: e.target.value }))}
                  />
                  <button type="button" onClick={() => handleAddComment(idea.id)}>
                    Comment
                  </button>
                </div>
              </div>
            </article>
          ))}
          {!ideas.length && (
            <p className="empty">No community trading ideas yet — publish the first live chart setup above!</p>
          )}
        </div>
      </section>
    </div>
  );
}

export default Community;
