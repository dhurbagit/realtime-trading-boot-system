import api from "./axios";

export async function getSymbols() {
  const response = await api.get("/api/markets/symbols");
  return response.data.data;
}

export async function getMarketOptions() {
  const response = await api.get("/api/markets/options");
  return response.data.data;
}

export async function getCandles({ symbol = "BTCUSDT", interval = "1m", limit = 250 } = {}) {
  const response = await api.get("/api/markets/candles", {
    params: { symbol, interval, limit }
  });
  return response.data.data;
}

export async function getHistory({ symbol = "BTCUSDT", interval = "1m", limit = 500 } = {}) {
  const response = await api.get("/api/markets/history", {
    params: { symbol, interval, limit }
  });
  return response.data.data;
}
