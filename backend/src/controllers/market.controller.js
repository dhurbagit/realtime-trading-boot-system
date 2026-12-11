const { prisma } = require("../config/db");
const { REGIONS, getRegion, getActiveGlobalSessions } = require("../config/regions");
const {
  supportedSymbols,
  supportedIntervals,
  fetchHistoricalCandles,
  testRegionConnectivity
} = require("../services/binance.service");
const { success } = require("../utils/response");

const defaultSymbols = supportedSymbols.map((name) => ({
  name,
  baseAsset: name.replace("USDT", ""),
  quoteAsset: "USDT",
  isActive: true
}));

async function getSymbols(req, res) {
  try {
    const savedSymbols = await prisma.symbol.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" }
    });

    if (savedSymbols.length) {
      const savedNames = new Set(savedSymbols.map((symbol) => symbol.name));
      return success(res, [...savedSymbols, ...defaultSymbols.filter((symbol) => !savedNames.has(symbol.name))]);
    }

    return success(res, defaultSymbols);
  } catch (err) {
    return success(res, defaultSymbols, "Default symbols returned because database is unavailable");
  }
}

async function getCandles(req, res) {
  try {
    const symbolName = String(req.query.symbol || "BTCUSDT").toUpperCase();
    const interval = String(req.query.interval || "1m");
    const limit = Math.min(Number(req.query.limit || 250), 500);

    const symbol = await prisma.symbol.findUnique({
      where: { name: symbolName }
    });

    if (!symbol) {
      return success(res, []);
    }

    const candles = await prisma.candle.findMany({
      where: {
        symbolId: symbol.id,
        interval
      },
      orderBy: { openTime: "desc" },
      take: limit
    });

    const normalizedCandles = candles
      .reverse()
      .map((candle) => ({
        ...candle,
        symbol: symbol.name,
        open: Number(candle.open),
        high: Number(candle.high),
        low: Number(candle.low),
        close: Number(candle.close),
        volume: Number(candle.volume)
      }));

    return success(res, normalizedCandles);
  } catch (err) {
    return success(res, [], "No stored candles returned because database is unavailable");
  }
}

async function getHistory(req, res) {
  try {
    const symbol = String(req.query.symbol || "BTCUSDT").toUpperCase();
    const interval = String(req.query.interval || "1m");
    const limit = Math.min(Number(req.query.limit || 500), 1000);
    const region = getRegion(req.query.region).code;

    const candles = await fetchHistoricalCandles({ symbol, interval, limit, store: true, region });
    return success(res, candles, `Historical candles loaded (${region})`);
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
}

async function getOptions(req, res) {
  return success(res, {
    symbols: supportedSymbols,
    intervals: supportedIntervals,
    regions: REGIONS
  });
}

async function getRegions(req, res) {
  return success(res, {
    regions: REGIONS,
    sessions: getActiveGlobalSessions()
  });
}

async function testRegion(req, res) {
  try {
    const { region = "GLOBAL", symbol = "BTCUSDT" } = req.body || {};
    const result = await testRegionConnectivity({ region, symbol });
    return success(res, result, result.ok ? "Region feed connected" : "Region feed unreachable");
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
}

module.exports = { getSymbols, getCandles, getHistory, getOptions, getRegions, testRegion };
