import api from "./axios";

const AI_TIMEOUT = 45000;

export async function getAiStatus() {
  const response = await api.get("/api/ai/status");
  return response.data.data;
}

export async function chatWithAi(payload) {
  const response = await api.post("/api/ai/chat", payload, { timeout: AI_TIMEOUT });
  return response.data.data;
}

export async function getMarketBrief(payload) {
  const response = await api.post("/api/ai/market-brief", payload, { timeout: AI_TIMEOUT });
  return response.data.data;
}

export async function getTradeCoachReview() {
  const response = await api.post("/api/ai/trade-coach", {}, { timeout: AI_TIMEOUT });
  return response.data.data;
}

export async function getBacktestReview(payload) {
  const response = await api.post("/api/ai/backtest-review", payload, { timeout: AI_TIMEOUT });
  return response.data.data;
}

export async function updateGeminiConfig(payload) {
  const response = await api.post("/api/ai/key", payload);
  return response.data.data;
}

export async function getAiLogs() {
  const response = await api.get("/api/ai/logs");
  return response.data.data;
}
