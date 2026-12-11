import api from "./axios";

export async function getSymbols() {
  const response = await api.get("/api/markets/symbols");
  return response.data.data;
}

export async function getMarketOptions() {
  const response = await api.get("/api/markets/options");
  return response.data.data;
}

export async function getRegions() {
  const response = await api.get("/api/markets/regions");
  return response.data.data;
}

export async function testRegionFeed(payload) {
  const response = await api.post("/api/markets/test-region", payload, { timeout: 20000 });
  return response.data.data;
}

export async function getCandles({ symbol = "BTCUSDT", interval = "1m", limit = 250 } = {}) {
  const response = await api.get("/api/markets/candles", {
    params: { symbol, interval, limit }
  });
  return response.data.data;
}

export async function getHistory({ symbol = "BTCUSDT", interval = "1m", limit = 500, region = "GLOBAL" } = {}) {
  const response = await api.get("/api/markets/history", {
    params: { symbol, interval, limit, region }
  });
  return response.data.data;
}
