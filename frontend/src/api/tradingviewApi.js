import api from "./axios";

const AI_TIMEOUT = 45000;

// Screener & Historical Snapshots
export async function getScreener() {
  const res = await api.get("/api/tradingview/screener");
  return res.data.data;
}

export async function refreshScreener() {
  const res = await api.post("/api/tradingview/screener/refresh");
  return res.data.data;
}

export async function getScreenerHistory(symbol, limit = 60) {
  const res = await api.get("/api/tradingview/screener/history", { params: { symbol, limit } });
  return res.data.data;
}

// Server-side Alerts
export async function getAlerts() {
  const res = await api.get("/api/tradingview/alerts");
  return res.data.data;
}

export async function createAlert(payload) {
  const res = await api.post("/api/tradingview/alerts", payload);
  return res.data.data;
}

export async function deleteAlert(id) {
  const res = await api.delete(`/api/tradingview/alerts/${id}`);
  return res.data.data;
}

// Chart Drawings
export async function getDrawings(symbol, interval) {
  const res = await api.get("/api/tradingview/drawings", { params: { symbol, interval } });
  return res.data.data;
}

export async function createDrawing(payload) {
  const res = await api.post("/api/tradingview/drawings", payload);
  return res.data.data;
}

export async function deleteDrawing(id) {
  const res = await api.delete(`/api/tradingview/drawings/${id}`);
  return res.data.data;
}

// Pine Script Studio & Backtesting
export async function getPineScripts() {
  const res = await api.get("/api/tradingview/pine-scripts");
  return res.data.data;
}

export async function savePineScript(payload) {
  const res = await api.post("/api/tradingview/pine-scripts", payload);
  return res.data.data;
}

export async function deletePineScript(id) {
  const res = await api.delete(`/api/tradingview/pine-scripts/${id}`);
  return res.data.data;
}

export async function runPineBacktest(payload) {
  const res = await api.post("/api/tradingview/pine-scripts/backtest", payload, { timeout: 30000 });
  return res.data.data;
}

export async function getBacktestRuns() {
  const res = await api.get("/api/tradingview/backtest-runs");
  return res.data.data;
}

export async function generatePineWithAi(payload) {
  const res = await api.post("/api/ai/pine-script", payload, { timeout: AI_TIMEOUT });
  return res.data.data;
}

// Brokers
export async function getBrokers() {
  const res = await api.get("/api/tradingview/brokers");
  return res.data.data;
}

export async function linkBroker(payload) {
  const res = await api.post("/api/tradingview/brokers", payload);
  return res.data.data;
}

export async function toggleBroker(id, isActive) {
  const res = await api.patch(`/api/tradingview/brokers/${id}`, { isActive });
  return res.data.data;
}

export async function deleteBroker(id) {
  const res = await api.delete(`/api/tradingview/brokers/${id}`);
  return res.data.data;
}

// Community Ideas
export async function getIdeas(params = {}) {
  const res = await api.get("/api/tradingview/ideas", { params });
  return res.data.data;
}

export async function createIdea(payload) {
  const res = await api.post("/api/tradingview/ideas", payload);
  return res.data.data;
}

export async function likeIdea(id) {
  const res = await api.post(`/api/tradingview/ideas/${id}/like`);
  return res.data.data;
}

export async function addIdeaComment(id, content) {
  const res = await api.post(`/api/tradingview/ideas/${id}/comments`, { content });
  return res.data.data;
}

export async function critiqueIdeaWithAi(id) {
  const res = await api.post(`/api/ai/ideas/${id}/critique`, {}, { timeout: AI_TIMEOUT });
  return res.data.data;
}
