const crypto = require("crypto");
const { prisma } = require("../config/db");
const { calculateIndicators } = require("./indicator.service");
const { getRegion } = require("../config/regions");
const { logger } = require("../utils/logger");

const TICKER_ENDPOINTS = [
  "https://api.binance.com/api/v3/ticker/24hr",
  "https://data-api.binance.vision/api/v3/ticker/24hr"
];

function getEncryptionKey() {
  return crypto
    .createHash("sha256")
    .update(process.env.JWT_SECRET || "candlemind-broker-encryption-key")
    .digest();
}

function encryptSecret(plainText) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(String(plainText), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

function computeTechnicalRating({ close, ema20, ema50, rsi14, changePercent }) {
  let score = 0;
  if (ema20 && close > ema20) score += 1;
  if (ema20 && close < ema20) score -= 1;
  if (ema20 && ema50 && ema20 > ema50) score += 1;
  if (ema20 && ema50 && ema20 < ema50) score -= 1;
  if (rsi14 !== null && rsi14 !== undefined) {
    if (rsi14 >= 55 && rsi14 <= 72) score += 1;
    else if (rsi14 <= 45 && rsi14 >= 28) score -= 1;
  }
  if (changePercent > 1.5) score += 1;
  if (changePercent < -1.5) score -= 1;

  if (score >= 3) return "STRONG BUY";
  if (score >= 1) return "BUY";
  if (score <= -3) return "STRONG SELL";
  if (score <= -1) return "SELL";
  return "NEUTRAL";
}

async function fetch24hTickers(symbolNames) {
  const query = encodeURIComponent(JSON.stringify(symbolNames));
  for (const endpoint of TICKER_ENDPOINTS) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 8000);
      const res = await fetch(`${endpoint}?symbols=${query}`, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) continue;
      const data = await res.json();
      if (Array.isArray(data) && data.length) return data;
    } catch {
      // Try next failover endpoint
    }
  }
  return [];
}

async function syncLiveMarketSnapshots(io = null) {
  const symbols = await prisma.symbol.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" }
  });
  if (!symbols.length) return [];

  const tickers = await fetch24hTickers(symbols.map((s) => s.name));
  if (!tickers.length) return [];

  const symbolMap = new Map(symbols.map((s) => [s.name, s]));
  const created = [];

  for (const ticker of tickers) {
    const dbSymbol = symbolMap.get(ticker.symbol);
    if (!dbSymbol) continue;

    const latestCandles = await prisma.candle.findMany({
      where: { symbolId: dbSymbol.id, interval: "1m" },
      orderBy: { openTime: "desc" },
      take: 80
    });

    let indicators = {};
    if (latestCandles.length >= 20) {
      const chronological = latestCandles.reverse().map((c) => ({
        open: Number(c.open),
        high: Number(c.high),
        low: Number(c.low),
        close: Number(c.close),
        volume: Number(c.volume)
      }));
      indicators = calculateIndicators(chronological);
    }

    const price = Number(ticker.lastPrice);
    const changePercent = Number(ticker.priceChangePercent);
    const rating = computeTechnicalRating({
      close: price,
      ema20: indicators.ema20,
      ema50: indicators.ema50,
      rsi14: indicators.rsi14,
      changePercent
    });

    const snapshot = await prisma.marketSnapshot.create({
      data: {
        symbolId: dbSymbol.id,
        price,
        changePercent,
        high24h: Number(ticker.highPrice),
        low24h: Number(ticker.lowPrice),
        volume24h: Number(ticker.volume),
        quoteVolume24h: Number(ticker.quoteVolume),
        rsi14: indicators.rsi14 ?? null,
        ema20: indicators.ema20 ?? null,
        ema50: indicators.ema50 ?? null,
        rating
      },
      include: { symbol: true }
    });

    created.push(snapshot);
  }

  if (io && created.length) {
    io.emit("screener:update", created.map(serializeSnapshot));
  }

  return created;
}

function serializeSnapshot(s) {
  return {
    id: s.id,
    symbol: s.symbol?.name,
    baseAsset: s.symbol?.baseAsset,
    price: Number(s.price),
    changePercent: Number(s.changePercent),
    high24h: Number(s.high24h),
    low24h: Number(s.low24h),
    volume24h: Number(s.volume24h),
    quoteVolume24h: Number(s.quoteVolume24h),
    rsi14: s.rsi14 !== null ? Number(s.rsi14) : null,
    ema20: s.ema20 !== null ? Number(s.ema20) : null,
    ema50: s.ema50 !== null ? Number(s.ema50) : null,
    rating: s.rating,
    capturedAt: s.capturedAt
  };
}

async function getLiveScreener() {
  const symbols = await prisma.symbol.findMany({ where: { isActive: true }, orderBy: { name: "asc" } });
  const rows = [];

  for (const sym of symbols) {
    const latest = await prisma.marketSnapshot.findFirst({
      where: { symbolId: sym.id },
      orderBy: { capturedAt: "desc" },
      include: { symbol: true }
    });
    if (latest) rows.push(serializeSnapshot(latest));
  }

  const totalHistorySnapshots = await prisma.marketSnapshot.count();
  return { rows, totalHistorySnapshots };
}

async function getScreenerHistory(symbolName, limit = 100) {
  const sym = await prisma.symbol.findUnique({ where: { name: String(symbolName || "BTCUSDT").toUpperCase() } });
  if (!sym) return [];

  const history = await prisma.marketSnapshot.findMany({
    where: { symbolId: sym.id },
    orderBy: { capturedAt: "desc" },
    take: Math.min(Number(limit) || 100, 500),
    include: { symbol: true }
  });

  return history.reverse().map(serializeSnapshot);
}

// ---------- Server-Side Price & Indicator Alerts ----------
async function listAlerts(userId = null) {
  return prisma.priceAlert.findMany({
    where: userId ? { userId } : {},
    orderBy: { createdAt: "desc" },
    take: 50,
    include: { symbol: true }
  });
}

async function createAlert(userId, { symbol, condition, targetValue, note }) {
  const sym = await prisma.symbol.findUnique({ where: { name: String(symbol || "BTCUSDT").toUpperCase() } });
  if (!sym) throw new Error("Unknown symbol");

  const validConditions = ["PRICE_ABOVE", "PRICE_BELOW", "RSI_ABOVE", "RSI_BELOW"];
  const cond = String(condition || "").toUpperCase();
  if (!validConditions.includes(cond)) throw new Error("Invalid alert condition");

  const target = Number(targetValue);
  if (!Number.isFinite(target) || target <= 0) throw new Error("Valid target value is required");

  return prisma.priceAlert.create({
    data: {
      userId: userId || null,
      symbolId: sym.id,
      condition: cond,
      targetValue: target,
      note: note ? String(note).trim() : null,
      status: "ACTIVE"
    },
    include: { symbol: true }
  });
}

async function deleteAlert(userId, id) {
  const existing = await prisma.priceAlert.findUnique({ where: { id: Number(id) } });
  if (!existing) throw new Error("Alert not found");
  if (userId && existing.userId && existing.userId !== userId) {
    throw new Error("Cannot delete another user's alert");
  }
  await prisma.priceAlert.delete({ where: { id: Number(id) } });
  return { deleted: true, id: Number(id) };
}

async function evaluateAlertsForTick(io, { symbol, close, rsi14 = null }) {
  const sym = await prisma.symbol.findUnique({ where: { name: String(symbol).toUpperCase() } });
  if (!sym) return [];

  const activeAlerts = await prisma.priceAlert.findMany({
    where: { symbolId: sym.id, status: "ACTIVE" },
    include: { symbol: true }
  });

  if (!activeAlerts.length) return [];

  const triggered = [];
  for (const alert of activeAlerts) {
    const target = Number(alert.targetValue);
    let hit = false;
    let observed = Number(close);

    if (alert.condition === "PRICE_ABOVE" && Number(close) >= target) hit = true;
    else if (alert.condition === "PRICE_BELOW" && Number(close) <= target) hit = true;
    else if (alert.condition === "RSI_ABOVE" && rsi14 !== null && Number(rsi14) >= target) {
      hit = true;
      observed = Number(rsi14);
    } else if (alert.condition === "RSI_BELOW" && rsi14 !== null && Number(rsi14) <= target) {
      hit = true;
      observed = Number(rsi14);
    }

    if (hit) {
      const updated = await prisma.priceAlert.update({
        where: { id: alert.id },
        data: {
          status: "TRIGGERED",
          triggeredPrice: observed,
          triggeredAt: new Date()
        },
        include: { symbol: true }
      });
      triggered.push(updated);

      if (io) {
        io.emit("alert:triggered", updated);
        io.emit("alert:new", {
          type: "SIGNAL",
          message: `Server Alert Triggered: ${sym.name} ${alert.condition.replace("_", " ")} ${target} (now ${observed.toFixed(2)})`
        });
      }
    }
  }

  return triggered;
}

// ---------- Chart Drawings ----------
async function listDrawings(symbol, interval) {
  const sym = await prisma.symbol.findUnique({ where: { name: String(symbol || "BTCUSDT").toUpperCase() } });
  if (!sym) return [];

  return prisma.chartDrawing.findMany({
    where: { symbolId: sym.id, interval: String(interval || "1m") },
    orderBy: { createdAt: "asc" }
  });
}

async function createDrawing(userId, { symbol, interval = "1m", type = "HORIZONTAL_LINE", label, price, color = "#f59e0b" }) {
  const sym = await prisma.symbol.findUnique({ where: { name: String(symbol || "BTCUSDT").toUpperCase() } });
  if (!sym) throw new Error("Unknown symbol");

  const numericPrice = Number(price);
  if (!Number.isFinite(numericPrice) || numericPrice <= 0) throw new Error("Valid price is required");

  return prisma.chartDrawing.create({
    data: {
      userId: userId || null,
      symbolId: sym.id,
      interval: String(interval),
      type,
      label: label ? String(label).trim() : `Level ${numericPrice.toFixed(2)}`,
      price: numericPrice,
      color
    }
  });
}

async function deleteDrawing(id) {
  await prisma.chartDrawing.delete({ where: { id: Number(id) } });
  return { deleted: true, id: Number(id) };
}

// ---------- Pine Script Studio & Real-DB Backtest Engine ----------
function parsePineParameters(code = "") {
  const text = String(code);
  const fastMatch = text.match(/(?:fast|short)[^\d\n]{0,20}(\d+)/i) || text.match(/ta\.ema\(\s*close\s*,\s*(\d+)\s*\)/i);
  const slowMatch = text.match(/(?:slow|long)[^\d\n]{0,20}(\d+)/i);
  const rsiLenMatch = text.match(/ta\.rsi\(\s*close\s*,\s*(\d+)\s*\)/i);
  const rsiLowMatch = text.match(/(?:rsiOversold|rsiBuy|oversold)[^\d\n]{0,15}(\d+)/i);
  const rsiHighMatch = text.match(/(?:rsiOverbought|rsiSell|overbought)[^\d\n]{0,15}(\d+)/i);
  const slMatch = text.match(/(?:stopLoss|slPct|stop_loss)[^\d\n]{0,15}(\d+(?:\.\d+)?)/i);
  const tpMatch = text.match(/(?:takeProfit|tpPct|take_profit)[^\d\n]{0,15}(\d+(?:\.\d+)?)/i);

  const usesBollinger = /ta\.bb\b|bollinger/i.test(text);
  const usesMacd = /ta\.macd\b|macd/i.test(text);
  const usesRsi = /ta\.rsi\b|rsi/i.test(text);

  return {
    fastEma: Math.min(Math.max(Number(fastMatch?.[1] || 20), 5), 100),
    slowEma: Math.min(Math.max(Number(slowMatch?.[1] || 50), 10), 200),
    rsiLength: Math.min(Math.max(Number(rsiLenMatch?.[1] || 14), 5), 50),
    rsiBuy: Number(rsiLowMatch?.[1] || 40),
    rsiSell: Number(rsiHighMatch?.[1] || 65),
    stopLossPct: Number(slMatch?.[1] || 1.0),
    takeProfitPct: Number(tpMatch?.[1] || 2.0),
    usesBollinger,
    usesMacd,
    usesRsi
  };
}

function calcSimpleEma(values, period) {
  if (values.length < period) return null;
  const k = 2 / (period + 1);
  let ema = values.slice(0, period).reduce((s, v) => s + v, 0) / period;
  for (let i = period; i < values.length; i += 1) {
    ema = (values[i] - ema) * k + ema;
  }
  return ema;
}

async function listPineScripts(userId = null) {
  return prisma.pineScript.findMany({
    where: userId ? { OR: [{ isPublic: true }, { userId }] } : { isPublic: true },
    orderBy: { updatedAt: "desc" },
    include: { user: { select: { id: true, name: true, role: true } } }
  });
}

async function savePineScript(userId, { id, name, description, code, symbol = "BTCUSDT", interval = "1m", isPublic = true }) {
  if (!name || !code) throw new Error("Script name and Pine Script code are required");

  if (id) {
    return prisma.pineScript.update({
      where: { id: Number(id) },
      data: { name, description, code, symbol: String(symbol).toUpperCase(), interval, isPublic }
    });
  }

  return prisma.pineScript.create({
    data: {
      userId: userId || null,
      name,
      description: description || "",
      code,
      symbol: String(symbol).toUpperCase(),
      interval,
      isPublic
    }
  });
}

async function deletePineScript(id) {
  await prisma.pineScript.delete({ where: { id: Number(id) } });
  return { deleted: true, id: Number(id) };
}

async function runPineScriptBacktest({ userId = null, pineScriptId = null, name = "Custom Pine Strategy", code, symbol = "BTCUSDT", interval = "1m", limit = 500 }) {
  const normalizedSymbol = String(symbol).toUpperCase();
  const sym = await prisma.symbol.findUnique({ where: { name: normalizedSymbol } });
  if (!sym) throw new Error("Symbol not found in database");

  const dbCandles = await prisma.candle.findMany({
    where: { symbolId: sym.id, interval },
    orderBy: { openTime: "desc" },
    take: Math.min(Number(limit) || 500, 1000)
  });

  if (dbCandles.length < 60) {
    throw new Error(`Need at least 60 live stored candles for ${normalizedSymbol}:${interval} (currently ${dbCandles.length}). Open the chart to sync history first.`);
  }

  const candles = dbCandles.reverse().map((c) => ({
    openTime: c.openTime,
    open: Number(c.open),
    high: Number(c.high),
    low: Number(c.low),
    close: Number(c.close),
    volume: Number(c.volume)
  }));

  const params = parsePineParameters(code);
  const closes = [];
  const trades = [];
  let openTrade = null;
  let equity = 10000;
  let peakEquity = equity;
  let maxDrawdown = 0;

  for (let i = 0; i < candles.length; i += 1) {
    const c = candles[i];
    closes.push(c.close);

    if (openTrade) {
      let exitPrice = null;
      if (openTrade.type === "BUY") {
        if (c.low <= openTrade.stopLoss) exitPrice = openTrade.stopLoss;
        else if (c.high >= openTrade.takeProfit) exitPrice = openTrade.takeProfit;
      } else {
        if (c.high >= openTrade.stopLoss) exitPrice = openTrade.stopLoss;
        else if (c.low <= openTrade.takeProfit) exitPrice = openTrade.takeProfit;
      }

      if (exitPrice !== null) {
        const pnl =
          openTrade.type === "BUY"
            ? (exitPrice - openTrade.entryPrice) * openTrade.quantity
            : (openTrade.entryPrice - exitPrice) * openTrade.quantity;
        equity += pnl;
        peakEquity = Math.max(peakEquity, equity);
        maxDrawdown = Math.max(maxDrawdown, peakEquity - equity);
        trades.push({ ...openTrade, exitPrice, profitLoss: Number(pnl.toFixed(4)), exitTime: c.openTime });
        openTrade = null;
      }
      continue;
    }

    if (i < Math.max(params.slowEma, 30)) continue;

    const fastEma = calcSimpleEma(closes, params.fastEma);
    const slowEma = calcSimpleEma(closes, params.slowEma);
    const indicators = calculateIndicators(candles.slice(Math.max(0, i - 60), i + 1));

    let signalType = "HOLD";
    if (params.usesBollinger && indicators.bollingerLower && indicators.bollingerUpper) {
      if (c.close <= indicators.bollingerLower) signalType = "BUY";
      else if (c.close >= indicators.bollingerUpper) signalType = "SELL";
    } else if (params.usesMacd && indicators.macdHistogram !== null) {
      if (indicators.macdHistogram > 0 && c.close > fastEma) signalType = "BUY";
      else if (indicators.macdHistogram < 0 && c.close < fastEma) signalType = "SELL";
    } else if (params.usesRsi && indicators.rsi14 !== null) {
      if (indicators.rsi14 <= params.rsiBuy && c.close >= fastEma * 0.995) signalType = "BUY";
      else if (indicators.rsi14 >= params.rsiSell && c.close <= fastEma * 1.005) signalType = "SELL";
    } else if (fastEma && slowEma) {
      if (fastEma > slowEma && c.close > fastEma) signalType = "BUY";
      else if (fastEma < slowEma && c.close < fastEma) signalType = "SELL";
    }

    if (signalType !== "HOLD") {
      const stopDist = c.close * (params.stopLossPct / 100);
      const takeDist = c.close * (params.takeProfitPct / 100);
      const riskUsd = equity * 0.01;
      const quantity = stopDist > 0 ? riskUsd / stopDist : 0.01;

      openTrade = {
        type: signalType,
        entryPrice: c.close,
        stopLoss: signalType === "BUY" ? c.close - stopDist : c.close + stopDist,
        takeProfit: signalType === "BUY" ? c.close + takeDist : c.close - takeDist,
        quantity,
        entryTime: c.openTime
      };
    }
  }

  const wins = trades.filter((t) => t.profitLoss > 0);
  const losses = trades.filter((t) => t.profitLoss <= 0);
  const profitLoss = trades.reduce((sum, t) => sum + t.profitLoss, 0);
  const winRate = trades.length ? Number(((wins.length / trades.length) * 100).toFixed(2)) : 0;
  const averageProfit = wins.length ? Number((wins.reduce((s, t) => s + t.profitLoss, 0) / wins.length).toFixed(4)) : 0;
  const averageLoss = losses.length ? Number((losses.reduce((s, t) => s + t.profitLoss, 0) / losses.length).toFixed(4)) : 0;

  const savedRun = await prisma.backtestRun.create({
    data: {
      userId: userId || null,
      pineScriptId: pineScriptId ? Number(pineScriptId) : null,
      symbol: normalizedSymbol,
      interval,
      strategy: name,
      candlesTested: candles.length,
      totalTrades: trades.length,
      winRate,
      profitLoss: Number(profitLoss.toFixed(4)),
      maxDrawdown: Number(maxDrawdown.toFixed(4)),
      averageProfit,
      averageLoss
    }
  });

  return {
    runId: savedRun.id,
    symbol: normalizedSymbol,
    interval,
    strategy: name,
    parsedParameters: params,
    candlesTested: candles.length,
    totalTrades: trades.length,
    winRate,
    profitLoss: Number(profitLoss.toFixed(4)),
    maxDrawdown: Number(maxDrawdown.toFixed(4)),
    averageProfit,
    averageLoss,
    finalEquity: Number(equity.toFixed(2)),
    recentTrades: trades.slice(-20)
  };
}

async function listBacktestRuns(userId = null) {
  return prisma.backtestRun.findMany({
    where: userId ? { userId } : {},
    orderBy: { createdAt: "desc" },
    take: 25
  });
}

// ---------- Third-Party Broker Integration (Encrypted, Paper-Safe) ----------
async function listBrokerAccounts(userId) {
  if (!userId) return [];
  const rows = await prisma.exchangeAccount.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" }
  });
  return rows.map((r) => ({
    id: r.id,
    exchangeName: r.exchangeName,
    isActive: r.isActive,
    apiKeyMasked: "Encrypted (AES-256-GCM)",
    createdAt: r.createdAt
  }));
}

async function linkBrokerAccount(userId, { exchangeName, apiKey, apiSecret }) {
  if (!userId) throw new Error("Login required to link a broker account");
  if (!exchangeName || !apiKey || !apiSecret) {
    throw new Error("Exchange name, API key, and API secret are required");
  }

  const created = await prisma.exchangeAccount.create({
    data: {
      userId,
      exchangeName: String(exchangeName).trim(),
      apiKeyEncrypted: encryptSecret(apiKey),
      apiSecretEncrypted: encryptSecret(apiSecret),
      isActive: false
    }
  });

  return {
    id: created.id,
    exchangeName: created.exchangeName,
    isActive: created.isActive,
    apiKeyMasked: "Encrypted (AES-256-GCM)",
    createdAt: created.createdAt
  };
}

async function toggleBrokerAccount(userId, id, isActive) {
  const existing = await prisma.exchangeAccount.findUnique({ where: { id: Number(id) } });
  if (!existing || existing.userId !== userId) throw new Error("Broker account not found");

  const updated = await prisma.exchangeAccount.update({
    where: { id: Number(id) },
    data: { isActive: Boolean(isActive) }
  });

  return {
    id: updated.id,
    exchangeName: updated.exchangeName,
    isActive: updated.isActive,
    apiKeyMasked: "Encrypted (AES-256-GCM)",
    createdAt: updated.createdAt
  };
}

async function deleteBrokerAccount(userId, id) {
  const existing = await prisma.exchangeAccount.findUnique({ where: { id: Number(id) } });
  if (!existing || existing.userId !== userId) throw new Error("Broker account not found");
  await prisma.exchangeAccount.delete({ where: { id: Number(id) } });
  return { deleted: true, id: Number(id) };
}

// ---------- Community & Trading Ideas ----------
async function listIdeas({ symbol = null, bias = null } = {}) {
  const where = {};
  if (symbol) {
    const sym = await prisma.symbol.findUnique({ where: { name: String(symbol).toUpperCase() } });
    if (sym) where.symbolId = sym.id;
  }
  if (bias && ["LONG", "SHORT", "NEUTRAL"].includes(String(bias).toUpperCase())) {
    where.bias = String(bias).toUpperCase();
  }

  return prisma.tradingIdea.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 40,
    include: {
      symbol: true,
      user: { select: { id: true, name: true, role: true, level: true } },
      comments: {
        orderBy: { createdAt: "asc" },
        include: { user: { select: { id: true, name: true, role: true, level: true } } }
      }
    }
  });
}

async function createIdea(userId, { symbol, interval = "1h", bias = "NEUTRAL", title, analysis, entryPrice, stopLoss, takeProfit }) {
  if (!title || !analysis) throw new Error("Title and market analysis are required");
  const sym = await prisma.symbol.findUnique({ where: { name: String(symbol || "BTCUSDT").toUpperCase() } });
  if (!sym) throw new Error("Unknown symbol");

  const validBias = ["LONG", "SHORT", "NEUTRAL"].includes(String(bias).toUpperCase())
    ? String(bias).toUpperCase()
    : "NEUTRAL";

  return prisma.tradingIdea.create({
    data: {
      userId: userId || null,
      symbolId: sym.id,
      interval: String(interval),
      bias: validBias,
      title: String(title).trim(),
      analysis: String(analysis).trim(),
      entryPrice: entryPrice ? Number(entryPrice) : null,
      stopLoss: stopLoss ? Number(stopLoss) : null,
      takeProfit: takeProfit ? Number(takeProfit) : null
    },
    include: {
      symbol: true,
      user: { select: { id: true, name: true, role: true, level: true } },
      comments: true
    }
  });
}

async function likeIdea(id) {
  return prisma.tradingIdea.update({
    where: { id: Number(id) },
    data: { likesCount: { increment: 1 } }
  });
}

async function addIdeaComment(userId, ideaId, content) {
  if (!content || !String(content).trim()) throw new Error("Comment text is required");
  return prisma.ideaComment.create({
    data: {
      ideaId: Number(ideaId),
      userId: userId || null,
      content: String(content).trim()
    },
    include: { user: { select: { id: true, name: true, role: true, level: true } } }
  });
}

module.exports = {
  syncLiveMarketSnapshots,
  getLiveScreener,
  getScreenerHistory,
  listAlerts,
  createAlert,
  deleteAlert,
  evaluateAlertsForTick,
  listDrawings,
  createDrawing,
  deleteDrawing,
  listPineScripts,
  savePineScript,
  deletePineScript,
  runPineScriptBacktest,
  listBacktestRuns,
  listBrokerAccounts,
  linkBrokerAccount,
  toggleBrokerAccount,
  deleteBrokerAccount,
  listIdeas,
  createIdea,
  likeIdea,
  addIdeaComment
};
