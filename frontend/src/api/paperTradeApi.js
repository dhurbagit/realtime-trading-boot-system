import api from "./axios";

export async function getPaperTrades() {
  const response = await api.get("/api/paper-trades");
  return response.data.data;
}

export async function getPaperAccount() {
  const response = await api.get("/api/paper-trades/account");
  return response.data.data;
}

export async function getTradeJournal() {
  const response = await api.get("/api/paper-trades/journal");
  return response.data.data;
}

export async function openPaperTrade({ signalId, quantity }) {
  const response = await api.post("/api/paper-trades", { signalId, quantity });
  return response.data.data;
}

export async function closePaperTrade({ tradeId, exitPrice }) {
  const response = await api.post(`/api/paper-trades/${tradeId}/close`, { exitPrice });
  return response.data.data;
}
