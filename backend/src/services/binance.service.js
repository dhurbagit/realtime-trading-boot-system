const WebSocket = require("ws");
const { prisma } = require("../config/db");
const { calculateIndicators } = require("./indicator.service");
const { generateSignal } = require("./signal.service");
const { autoCloseOpenTradesForCandle } = require("./paperTrade.service");
const { logger } = require("../utils/logger");

const supportedSymbols = ["BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT", "XRPUSDT"];
const supportedIntervals = ["1m", "5m", "15m", "1h", "4h"];
const streams = new Map();
const candleHistory = new Map();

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

    const signal = await generateSignal({
      symbolId: symbol.id,
      interval: candle.interval,
      candle,
      indicators,
      higherTimeframeIndicators: indicators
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

    await autoCloseOpenTradesForCandle(io, candle);
    io.to(room).emit("bot:status", { message: `Closed candle processed for ${room}` });
  } catch (error) {
    logger.error(`Closed candle processing failed: ${error.message}`);
  }
}

async function fetchHistoricalCandles({ symbol = "BTCUSDT", interval = "1m", limit = 500, store = true }) {
  const normalizedSymbol = String(symbol).toUpperCase();
  const url = `https://api.binance.com/api/v3/klines?symbol=${normalizedSymbol}&interval=${interval}&limit=${limit}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Binance history request failed with ${response.status}`);

  const rows = await response.json();
  const candles = rows.map((row) => normalizeRestCandle(row, normalizedSymbol, interval));

  if (store) {
    for (const candle of candles) {
      await saveClosedCandle(candle);
    }
    candleHistory.set(roomName(normalizedSymbol, interval), candles.slice(-300));
  }

  return candles;
}

async function subscribeStream(io, symbol = "BTCUSDT", interval = "1m") {
  const normalizedSymbol = String(symbol).toUpperCase();
  if (!supportedSymbols.includes(normalizedSymbol)) throw new Error("Unsupported symbol");
  if (!supportedIntervals.includes(interval)) throw new Error("Unsupported interval");

  const room = roomName(normalizedSymbol, interval);
  if (streams.has(room)) return streams.get(room);

  try {
    const history = await fetchHistoricalCandles({ symbol: normalizedSymbol, interval, limit: 300, store: true });
    candleHistory.set(room, history);
  } catch (error) {
    logger.error(`Historical preload failed for ${room}: ${error.message}`);
  }

  const stream = `${normalizedSymbol.toLowerCase()}@kline_${interval}`;
  const ws = new WebSocket(`wss://stream.binance.com:9443/ws/${stream}`);

  ws.on("open", () => {
    logger.info(`Connected to Binance stream ${stream}`);
    io.to(room).emit("bot:status", { message: `Connected to Binance ${room}` });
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
    if (candle.isClosed) await handleClosedCandle(io, candle);
  });

  ws.on("error", (error) => {
    logger.error(`Binance WebSocket error for ${room}: ${error.message}`);
    io.to(room).emit("alert:new", { type: "ERROR", message: `Binance stream error for ${room}` });
  });

  ws.on("close", () => {
    streams.delete(room);
    logger.info(`Binance stream closed for ${room}`);
    setTimeout(() => subscribeStream(io, normalizedSymbol, interval).catch(() => null), 5000);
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
  normalizeKlineMessage,
  loadStoredHistory
};
