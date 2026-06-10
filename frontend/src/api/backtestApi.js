import api from "./axios";

export async function runBacktest(payload) {
  const response = await api.post("/api/backtest/run", payload);
  return response.data.data;
}
