const WebSocket = require("ws");
const { prisma } = require("../config/db");
const { getRegion } = require("../config/regions");
const { calculateIndicators } = require("./indicator.service");
const { generateSignal } = require("./signal.service");
const { autoCloseOpenTradesForCandle } = require("./paperTrade.service");
const { evaluateAlertsForTick } = require("./tradingview.service");
const {
  evaluateRealtimeBuySellAlerts,
  evaluateRealtimeExitAlerts
} = require("./alertEngine.service");
const { logger } = require("../utils/logger");

const supportedSymbols = ["BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT", "XRPUSDT"];
const supportedIntervals = ["1m", "5m", "15m", "1h", "4h"];
const streams = new Map();
const candleHistory = new Map();
const lastLivePersistAt = new Map();

function roomName(symbol, interval) {
  return `${String(symbol).toUpperCase()}:${interval}`;
}

function splitSymbol(symbol) {
  if (symbol.endsWith("USDT")) return { baseAsset: symbol.replace("USDT", ""), quoteAsset: "USDT" };
  return { baseAsset: symbol.slice(0, 3), quoteAsset: symbol.slice(3) };
}

async function upsertSymbol(symbolName) {
  const name = String(symbolName).toUpperCase();
  const { baseAsset, quoteAsset } = splitSymbol(name);
  return prisma.symbol.upsert({
    where: { name },
    update: { isActive: true },
    create: { name, baseAsset, quoteAsset, isActive: true }
  });
}

function normalizeKlineMessage(rawMessage) {
  const parsed = JSON.parse(rawMessage);
  const kline = parsed.k;
  return {
    symbol: kline.s,
    interval: kline.i,
    openTime: new Date(kline.t),
    closeTime: new Date(kline.T),
    open: Number(kline.o),
    high: Number(kline.h),
    low: Number(kline.l),
    close: Number(kline.c),
    volume: Number(kline.v),
    isClosed: Boolean(kline.x)
  };
}

function normalizeRestCandle(raw, symbol, interval) {
  return {
    symbol,
    interval,
    openTime: new Date(raw[0]),
    open: Number(raw[1]),
    high: Number(raw[2]),
    low: Number(raw[3]),
    close: Number(raw[4]),
    volume: Number(raw[5]),
    closeTime: new Date(raw[6]),
    isClosed: true
  };
}

async function saveClosedCandle(candle) {
  const symbol = await upsertSymbol(candle.symbol);
  return prisma.candle.upsert({
    where: {
      symbolId_interval_openTime: {
        symbolId: symbol.id,
        interval: candle.interval,
        openTime: candle.openTime
      }
    },
    update: {
      closeTime: candle.closeTime,
      open: candle.open,
      high: candle.high,
      low: candle.low,
      close: candle.close,
      volume: candle.volume,
      isClosed: candle.isClosed
    },
    create: {
      symbolId: symbol.id,
      interval: candle.interval,
      openTime: candle.openTime,
      closeTime: candle.closeTime,
      open: candle.open,
      high: candle.high,
      low: candle.low,
      close: candle.close,
      volume: candle.volume,
      isClosed: candle.isClosed
    }
  });
}

async function saveIndicator(symbolId, interval, candleId, indicators) {
  return prisma.indicator.create({
    data: {
      symbolId,
      interval,
      candleId,
      ema20: indicators.ema20,
      ema50: indicators.ema50,
      ema200: indicators.ema200,
      rsi14: indicators.rsi14,
      macd: indicators.macd,
      macdSignal: indicators.macdSignal,
      macdHistogram: indicators.macdHistogram,
      atr14: indicators.atr14,
      bollingerUpper: indicators.bollingerUpper,
      bollingerMiddle: indicators.bollingerMiddle,
      bollingerLower: indicators.bollingerLower,
      volumeAverage: indicators.volumeAverage
    }
  });
}

async function saveSignal(symbolId, interval, signal) {
  return prisma.signal.create({
    data: {
      symbolId,
      interval,
      type: signal.type,
      strength: signal.strength,
      entryPrice: signal.entryPrice,
      stopLoss: signal.stopLoss,
      takeProfit: signal.takeProfit,
      riskAmount: signal.riskAmount,
      rewardAmount: signal.rewardAmount,
      riskReward: signal.riskReward,
      suggestedPositionSize: signal.suggestedPositionSize,
      confidence: signal.confidence,
      reason: signal.reason,
      status: "ACTIVE"
    },
    include: { symbol: true }
  });
}

async function loadStoredHistory(symbol, interval, limit = 250) {
  const dbSymbol = await upsertSymbol(symbol);
  const candles = await prisma.candle.findMany({
    where: { symbolId: dbSymbol.id, interval },
    orderBy: { openTime: "desc" },
    take: limit
  });
  return candles.reverse().map((candle) => ({
    symbol,
    interval,
    openTime: candle.openTime,
    closeTime: candle.closeTime,
    open: Number(candle.open),
    high: Number(candle.high),
    low: Number(candle.low),
    close: Number(candle.close),
    volume: Number(candle.volume),
    isClosed: candle.isClosed
  }));
}

function getHigherTimeframe(interval) {
  if (interval === "1m") return "15m";
  if (interval === "5m") return "15m";
  if (interval === "15m") return "1h";
  return "1h";
}

async function handleClosedCandle(io, candle) {
  const room = roomName(candle.symbol, candle.interval);
  const history = candleHistory.get(room) || (await loadStoredHistory(candle.symbol, candle.interval, 250));
  history.push(candle);
  candleHistory.set(room, history.slice(-300));

  try {
    const symbol = await upsertSymbol(candle.symbol);
    const savedCandle = await saveClosedCandle(candle);
    const indicators = calculateIndicators(candleHistory.get(room));
    await saveIndicator(symbol.id, candle.interval, savedCandle.id, indicators);

    // Real Multi-Timeframe Confluence: load true higher-timeframe candles from PostgreSQL
    let higherTimeframeIndicators = indicators;
    const htfInterval = getHigherTimeframe(candle.interval);
    if (htfInterval !== candle.interval) {
      const htfCandles = await loadStoredHistory(candle.symbol, htfInterval, 220).catch(() => []);
      if (htfCandles.length >= 60) {
        higherTimeframeIndicators = calculateIndicators(htfCandles);
      }
    }

    const signal = await generateSignal({
      symbolId: symbol.id,
      interval: candle.interval,
      candle,
      indicators,
      higherTimeframeIndicators
    });
    const savedSignal = await saveSignal(symbol.id, candle.interval, signal);

    const signalPayload = {
      ...savedSignal,
      symbol: candle.symbol,
      entryPrice: Number(savedSignal.entryPrice),
      stopLoss: savedSignal.stopLoss ? Number(savedSignal.stopLoss) : null,
      takeProfit: savedSignal.takeProfit ? Number(savedSignal.takeProfit) : null,
      riskAmount: savedSignal.riskAmount ? Number(savedSignal.riskAmount) : null,
      rewardAmount: savedSignal.rewardAmount ? Number(savedSignal.rewardAmount) : null,
      riskReward: savedSignal.riskReward ? Number(savedSignal.riskReward) : null,
      suggestedPositionSize: savedSignal.suggestedPositionSize ? Number(savedSignal.suggestedPositionSize) : null
    };

    io.to(room).emit("signal:new", signalPayload);
    if (signal.type !== "HOLD" && signal.confidence >= 85) {
      io.to(room).emit("alert:new", { type: "SIGNAL", message: `Strong ${signal.type} signal on ${room}` });
    }

    await evaluateRealtimeBuySellAlerts(io, {
      symbol: candle.symbol,
      interval: candle.interval,
      candle,
      indicators,
      signal: savedSignal
    });
    await evaluateRealtimeExitAlerts(io, {
      symbol: candle.symbol,
      candle,
      indicators,
      latestSignal: savedSignal
    });
    await evaluateAlertsForTick(io, {
      symbol: candle.symbol,
      close: candle.close,
      rsi14: indicators.rsi14 ?? null
    });
    io.to(room).emit("bot:status", { message: `Closed candle & indicators saved to DB for ${room}` });
  } catch (error) {
    logger.error(`Closed candle processing failed: ${error.message}`);
  }
}

async function fetchHistoricalCandles({
  symbol = "BTCUSDT",
  interval = "1m",
  limit = 500,
  store = true,
  region = "GLOBAL"
}) {
  const normalizedSymbol = String(symbol).toUpperCase();
  const regionConfig = getRegion(region);

  let rows = null;
  let lastError = null;

  for (const endpoint of regionConfig.restEndpoints) {
    const url = `${endpoint}?symbol=${normalizedSymbol}&interval=${interval}&limit=${limit}`;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const response = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);

      if (!response.ok) {
        lastError = new Error(`${endpoint} returned HTTP ${response.status}`);
        continue;
      }

      const data = await response.json();
      if (Array.isArray(data) && data.length > 0) {
        rows = data;
        break;
      }
    } catch (err) {
      lastError = err;
    }
  }

  if (!rows) {
    const stored = await loadStoredHistory(normalizedSymbol, interval, limit).catch(() => []);
    if (stored.length) {
      logger.info(`Using ${stored.length} stored candles for ${normalizedSymbol}:${interval} (${regionConfig.code})`);
      return stored;
    }
    throw new Error(`Regional feed failed for ${regionConfig.name}: ${lastError?.message || "No data"}`);
  }

  const candles = rows.map((row) => normalizeRestCandle(row, normalizedSymbol, interval));

  if (store) {
    for (const candle of candles) {
      await saveClosedCandle(candle);
    }
    candleHistory.set(roomName(normalizedSymbol, interval), candles.slice(-300));
  }

  return candles;
}

async function testRegionConnectivity({ region = "GLOBAL", symbol = "BTCUSDT" } = {}) {
  const regionConfig = getRegion(region);
  const normalizedSymbol = String(symbol || "BTCUSDT").toUpperCase();
  const attempts = [];

  for (const endpoint of regionConfig.restEndpoints) {
    const startedAt = Date.now();
    const url = `${endpoint}?symbol=${normalizedSymbol}&interval=1m&limit=2`;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
      const response = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);
      const latencyMs = Date.now() - startedAt;

      if (!response.ok) {
        attempts.push({ endpoint, ok: false, status: response.status, latencyMs });
        continue;
      }

      const rows = await response.json();
      const latestClose = Array.isArray(rows) && rows.length ? Number(rows[rows.length - 1][4]) : null;

      return {
        ok: true,
        region: regionConfig,
        symbol: normalizedSymbol,
        activeEndpoint: endpoint,
        latencyMs,
        priceUsd: latestClose,
        priceLocal: latestClose !== null ? Number((latestClose * regionConfig.usdRate).toFixed(2)) : null,
        attempts: [...attempts, { endpoint, ok: true, status: response.status, latencyMs }],
        testedAt: new Date().toISOString()
      };
    } catch (err) {
      attempts.push({
        endpoint,
        ok: false,
        error: err.message,
        latencyMs: Date.now() - startedAt
      });
    }
  }

  return {
    ok: false,
    region: regionConfig,
    symbol: normalizedSymbol,
    activeEndpoint: null,
    latencyMs: null,
    priceUsd: null,
    priceLocal: null,
    attempts,
    testedAt: new Date().toISOString()
  };
}

async function subscribeStream(io, symbol = "BTCUSDT", interval = "1m", region = "GLOBAL") {
  const normalizedSymbol = String(symbol).toUpperCase();
  if (!supportedSymbols.includes(normalizedSymbol)) throw new Error("Unsupported symbol");
  if (!supportedIntervals.includes(interval)) throw new Error("Unsupported interval");

  const regionConfig = getRegion(region);
  const room = roomName(normalizedSymbol, interval);
  if (streams.has(room)) return streams.get(room);

  try {
    const history = await fetchHistoricalCandles({
      symbol: normalizedSymbol,
      interval,
      limit: 300,
      store: true,
      region: regionConfig.code
    });
    candleHistory.set(room, history);
  } catch (error) {
    logger.error(`Historical preload failed for ${room} (${regionConfig.code}): ${error.message}`);
  }

  const stream = `${normalizedSymbol.toLowerCase()}@kline_${interval}`;
  const wsBase = regionConfig.wsEndpoints[0] || "wss://stream.binance.com:9443/ws";
  const ws = new WebSocket(`${wsBase}/${stream}`);

  ws.on("open", () => {
    logger.info(`Connected to ${regionConfig.exchangeLabel} stream ${stream} (${regionConfig.code})`);
    io.to(room).emit("bot:status", {
      message: `Connected to ${regionConfig.exchangeLabel} (${regionConfig.shortName}) for ${room}`
    });
  });

  ws.on("message", async (message) => {
    const candle = normalizeKlineMessage(message);
    io.to(room).emit("market:price", {
      symbol: candle.symbol,
      interval: candle.interval,
      price: candle.close,
      eventTime: new Date().toISOString()
    });
    io.to(room).emit("market:candle", candle);

    if (candle.isClosed) {
      lastLivePersistAt.set(room, Date.now());
      await handleClosedCandle(io, candle);
    } else {
      // Continuously persist live forming candle into PostgreSQL every 5s + evaluate live alerts & SL/TP
      const now = Date.now();
      const lastSaved = lastLivePersistAt.get(room) || 0;
      if (now - lastSaved >= 5000) {
        lastLivePersistAt.set(room, now);
        saveClosedCandle(candle).catch((err) =>
          logger.error(`Live candle upsert failed for ${room}: ${err.message}`)
        );
        evaluateAlertsForTick(io, { symbol: candle.symbol, close: candle.close }).catch(() => null);
        evaluateRealtimeExitAlerts(io, { symbol: candle.symbol, candle }).catch(() => null);
      }
    }
  });

  ws.on("error", (error) => {
    logger.error(`Stream error for ${room} (${regionConfig.code}): ${error.message}`);
    io.to(room).emit("alert:new", { type: "ERROR", message: `Stream error for ${room} (${regionConfig.shortName})` });
  });

  ws.on("close", () => {
    streams.delete(room);
    logger.info(`Stream closed for ${room}`);
    setTimeout(() => subscribeStream(io, normalizedSymbol, interval, "GLOBAL").catch(() => null), 5000);
  });

  streams.set(room, ws);
  return ws;
}

function unsubscribeStreamIfUnused(io, symbol, interval) {
  const room = roomName(symbol, interval);
  const roomSize = io.sockets.adapter.rooms.get(room)?.size || 0;
  if (roomSize > 0) return;

  const ws = streams.get(room);
  if (ws) {
    ws.close();
    streams.delete(room);
  }
}

function startBinanceStream(io, symbol = "BTCUSDT", interval = "1m") {
  return subscribeStream(io, symbol, interval);
}

module.exports = {
  supportedSymbols,
  supportedIntervals,
  roomName,
  startBinanceStream,
  subscribeStream,
  unsubscribeStreamIfUnused,
  fetchHistoricalCandles,
  testRegionConnectivity,
  normalizeKlineMessage,
  loadStoredHistory
};
