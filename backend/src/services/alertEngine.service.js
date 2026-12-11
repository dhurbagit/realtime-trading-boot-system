const { prisma } = require("../config/db");
const { closePaperTrade } = require("./paperTrade.service");
const { logger } = require("../utils/logger");

const ENTRY_RULE_OPTIONS = [
  {
    id: "EMA_TREND",
    label: "EMA 20 / 50 Trend Alignment",
    description: "Alerts Buy when price is above rising EMA 20/50, and Sell when price is below falling EMA 20/50."
  },
  {
    id: "RSI_ZONE",
    label: "RSI Momentum & Reversal Zone",
    description: "Alerts Buy on oversold bounce or bullish RSI (30–68), and Sell on overbought or bearish RSI."
  },
  {
    id: "MACD_CROSS",
    label: "MACD Histogram Momentum",
    description: "Confirms Buy when MACD histogram turns positive, and Sell when negative."
  },
  {
    id: "BOLLINGER_BOUNCE",
    label: "Bollinger Band Edge Bounce",
    description: "Alerts Buy near the Lower Bollinger Band and Sell near the Upper Bollinger Band."
  },
  {
    id: "VOLUME_SPIKE",
    label: "Above-Average Volume Surge",
    description: "Requires current candle volume to exceed the 20-candle average volume."
  },
  {
    id: "STRONG_CONFIDENCE_ONLY",
    label: "Strict High-Confidence Filter",
    description: "Only fires Buy/Sell alerts when multiple selected rules align strongly."
  }
];

const EXIT_RULE_OPTIONS = [
  {
    id: "EXIT_STOP_LOSS",
    label: "Stop Loss Protection",
    description: "Alerts and protects your account immediately if price hits your Stop Loss."
  },
  {
    id: "EXIT_TAKE_PROFIT",
    label: "Take Profit Target Hit",
    description: "Alerts and locks in gains as soon as price reaches your Take Profit target."
  },
  {
    id: "EXIT_TRAILING_STOP",
    label: "Dynamic Trailing Stop",
    description: "Tracks peak profit as price moves in your favor and triggers an exit if price pulls back."
  },
  {
    id: "EXIT_REVERSE_SIGNAL",
    label: "Opposite Signal Exit",
    description: "Alerts you to exit a Buy trade if a Sell signal fires (or exit a Sell trade on a Buy signal)."
  },
  {
    id: "EXIT_RSI_EXTREME",
    label: "RSI Extreme Profit-Lock",
    description: "Alerts to take profit on a Buy when RSI >= 75, or on a Sell when RSI <= 25."
  }
];

const DEFAULT_BOT_RULES = {
  entryRules: ["EMA_TREND", "RSI_ZONE", "MACD_CROSS", "BOLLINGER_BOUNCE", "VOLUME_SPIKE"],
  minRulesMatch: 2,
  exitRules: [
    "EXIT_STOP_LOSS",
    "EXIT_TAKE_PROFIT",
    "EXIT_TRAILING_STOP",
    "EXIT_REVERSE_SIGNAL",
    "EXIT_RSI_EXTREME"
  ],
  trailingStopPct: 0.6,
  autoCloseOnExit: true,
  alertChannels: {
    enabled: true,
    toast: true,
    sound: true,
    voice: false,
    browser: false,
    alertOnBuy: true,
    alertOnSell: true,
    alertOnExit: true,
    watchedSymbols: ["BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT", "XRPUSDT"]
  }
};

// In-memory trackers for trailing stops and exit alert cooldowns
const tradeHighWaterMark = new Map();
const lastExitAlertTime = new Map();
const lastEntryAlertKey = new Map();

function normalizeRulesFromSetting(setting) {
  const entry = setting?.entryRules && typeof setting.entryRules === "object" ? setting.entryRules : {};
  const exit = setting?.exitRules && typeof setting.exitRules === "object" ? setting.exitRules : {};
  const channels =
    setting?.alertChannels && typeof setting.alertChannels === "object" ? setting.alertChannels : {};

  return {
    entryRules: Array.isArray(entry.selected) ? entry.selected : DEFAULT_BOT_RULES.entryRules,
    minRulesMatch: Number(entry.minRulesMatch || DEFAULT_BOT_RULES.minRulesMatch),
    exitRules: Array.isArray(exit.selected) ? exit.selected : DEFAULT_BOT_RULES.exitRules,
    trailingStopPct: Number(exit.trailingStopPct ?? DEFAULT_BOT_RULES.trailingStopPct),
    autoCloseOnExit:
      typeof exit.autoCloseOnExit === "boolean" ? exit.autoCloseOnExit : DEFAULT_BOT_RULES.autoCloseOnExit,
    alertChannels: {
      ...DEFAULT_BOT_RULES.alertChannels,
      ...channels,
      watchedSymbols: Array.isArray(channels.watchedSymbols)
        ? channels.watchedSymbols
        : DEFAULT_BOT_RULES.alertChannels.watchedSymbols
    }
  };
}

async function getBotRules(userId = null) {
  const setting = await prisma.botSetting.findFirst({
    where: { userId },
    orderBy: { updatedAt: "desc" }
  });

  return {
    rules: normalizeRulesFromSetting(setting),
    catalog: {
      entryOptions: ENTRY_RULE_OPTIONS,
      exitOptions: EXIT_RULE_OPTIONS
    }
  };
}

async function saveBotRules(userId = null, payload = {}) {
  const current = (await getBotRules(userId)).rules;
  const nextEntryRules = Array.isArray(payload.entryRules) ? payload.entryRules : current.entryRules;
  const nextMinMatch = Math.min(Math.max(Number(payload.minRulesMatch || current.minRulesMatch), 1), 5);
  const nextExitRules = Array.isArray(payload.exitRules) ? payload.exitRules : current.exitRules;
  const nextTrailing = Math.min(Math.max(Number(payload.trailingStopPct ?? current.trailingStopPct), 0.1), 15);
  const nextAutoClose =
    typeof payload.autoCloseOnExit === "boolean" ? payload.autoCloseOnExit : current.autoCloseOnExit;
  const nextChannels = {
    ...current.alertChannels,
    ...(payload.alertChannels || {})
  };

  const entryRulesJson = { selected: nextEntryRules, minRulesMatch: nextMinMatch };
  const exitRulesJson = {
    selected: nextExitRules,
    trailingStopPct: nextTrailing,
    autoCloseOnExit: nextAutoClose
  };

  const existing = await prisma.botSetting.findFirst({
    where: { userId },
    orderBy: { updatedAt: "desc" }
  });

  if (existing) {
    await prisma.botSetting.update({
      where: { id: existing.id },
      data: {
        entryRules: entryRulesJson,
        exitRules: exitRulesJson,
        alertChannels: nextChannels
      }
    });
  } else {
    await prisma.botSetting.create({
      data: {
        userId,
        symbol: "BTCUSDT",
        interval: "1m",
        entryRules: entryRulesJson,
        exitRules: exitRulesJson,
        alertChannels: nextChannels
      }
    });
  }

  return getBotRules(userId);
}

function evaluateMultiRuleConditions(candle, indicators) {
  const close = Number(candle.close);
  const volume = Number(candle.volume || 0);
  const buyMatches = [];
  const sellMatches = [];

  if (indicators.ema20 && indicators.ema50) {
    if (close > indicators.ema20 && indicators.ema20 >= indicators.ema50) {
      buyMatches.push({ id: "EMA_TREND", label: "EMA 20/50 Bullish Trend" });
    } else if (close < indicators.ema20 && indicators.ema20 <= indicators.ema50) {
      sellMatches.push({ id: "EMA_TREND", label: "EMA 20/50 Bearish Trend" });
    }
  }

  if (indicators.rsi14 !== null && indicators.rsi14 !== undefined) {
    if (indicators.rsi14 <= 36 || (indicators.rsi14 >= 48 && indicators.rsi14 <= 66)) {
      buyMatches.push({
        id: "RSI_ZONE",
        label: indicators.rsi14 <= 36 ? `RSI Oversold (${indicators.rsi14.toFixed(1)})` : `RSI Bullish (${indicators.rsi14.toFixed(1)})`
      });
    } else if (indicators.rsi14 >= 68 || (indicators.rsi14 >= 34 && indicators.rsi14 <= 47)) {
      sellMatches.push({
        id: "RSI_ZONE",
        label: indicators.rsi14 >= 68 ? `RSI Overbought (${indicators.rsi14.toFixed(1)})` : `RSI Bearish (${indicators.rsi14.toFixed(1)})`
      });
    }
  }

  if (indicators.macdHistogram !== null && indicators.macdHistogram !== undefined) {
    if (indicators.macdHistogram > 0) {
      buyMatches.push({ id: "MACD_CROSS", label: "MACD Bullish Momentum" });
    } else if (indicators.macdHistogram < 0) {
      sellMatches.push({ id: "MACD_CROSS", label: "MACD Bearish Momentum" });
    }
  }

  if (indicators.bollingerLower && indicators.bollingerUpper) {
    if (close <= indicators.bollingerLower * 1.003) {
      buyMatches.push({ id: "BOLLINGER_BOUNCE", label: "Near Lower Bollinger Band" });
    } else if (close >= indicators.bollingerUpper * 0.997) {
      sellMatches.push({ id: "BOLLINGER_BOUNCE", label: "Near Upper Bollinger Band" });
    }
  }

  if (indicators.volumeAverage && volume > Number(indicators.volumeAverage) * 1.1) {
    buyMatches.push({ id: "VOLUME_SPIKE", label: "Volume Surge" });
    sellMatches.push({ id: "VOLUME_SPIKE", label: "Volume Surge" });
  }

  return { buyMatches, sellMatches };
}

async function evaluateRealtimeBuySellAlerts(io, { symbol, interval, candle, indicators, signal }) {
  if (!io || !indicators) return null;

  const { buyMatches, sellMatches } = evaluateMultiRuleConditions(candle, indicators);
  const close = Number(candle.close);

  let action = null;
  let matched = [];

  if (signal && (signal.type === "BUY" || signal.type === "SELL")) {
    action = signal.type;
    matched = action === "BUY" ? buyMatches : sellMatches;
  } else if (buyMatches.length >= 2 && buyMatches.length > sellMatches.length) {
    action = "BUY";
    matched = buyMatches;
  } else if (sellMatches.length >= 2 && sellMatches.length > buyMatches.length) {
    action = "SELL";
    matched = sellMatches;
  }

  if (!action) return null;

  const dedupeKey = `${symbol}:${interval}`;
  const last = lastEntryAlertKey.get(dedupeKey);
  const now = Date.now();
  // Avoid spamming identical alert within 90 seconds unless side flips
  if (last && last.action === action && now - last.time < 90_000) {
    return null;
  }
  lastEntryAlertKey.set(dedupeKey, { action, time: now });

  const stopLoss =
    signal?.stopLoss != null
      ? Number(signal.stopLoss)
      : Number((action === "BUY" ? close * 0.99 : close * 1.01).toFixed(4));
  const takeProfit =
    signal?.takeProfit != null
      ? Number(signal.takeProfit)
      : Number((action === "BUY" ? close * 1.02 : close * 0.98).toFixed(4));

  const payload = {
    id: `entry-${symbol}-${now}`,
    action,
    symbol,
    interval,
    price: close,
    stopLoss,
    takeProfit,
    confidence: signal?.confidence || Math.min(95, 50 + matched.length * 12),
    matchedRuleIds: matched.map((m) => m.id),
    matchedRules: matched.map((m) => m.label),
    message: `${action} opportunity on ${symbol} (${interval}) at $${close.toFixed(2)} — ${matched.map((m) => m.label).join(", ")}`,
    timestamp: new Date().toISOString()
  };

  io.emit("bot:tradeAlert", payload);
  io.emit("alert:new", { type: "SIGNAL", message: payload.message });
  return payload;
}

async function evaluateRealtimeExitAlerts(io, { symbol, candle, indicators = null, latestSignal = null }) {
  if (!io) return [];

  const dbSymbol = await prisma.symbol.findUnique({ where: { name: String(symbol).toUpperCase() } });
  if (!dbSymbol) return [];

  const openTrades = await prisma.paperTrade.findMany({
    where: { symbolId: dbSymbol.id, status: "OPEN" },
    include: { symbol: true, account: true }
  });

  if (!openTrades.length) return [];

  const close = Number(candle.close);
  const high = Number(candle.high || close);
  const low = Number(candle.low || close);
  const rsi14 = indicators?.rsi14 ?? null;
  const emitted = [];

  for (const trade of openTrades) {
    const { rules } = await getBotRules(trade.userId || null);
    const enabledExits = new Set(rules.exitRules);
    const stopLoss = trade.stopLoss ? Number(trade.stopLoss) : null;
    const takeProfit = trade.takeProfit ? Number(trade.takeProfit) : null;
    const entry = Number(trade.entryPrice);

    // Track peak favorable price for trailing stop
    const prevPeak = tradeHighWaterMark.get(trade.id) ?? entry;
    const nextPeak = trade.type === "BUY" ? Math.max(prevPeak, high) : Math.min(prevPeak, low);
    tradeHighWaterMark.set(trade.id, nextPeak);

    let exitReason = null;
    let exitRuleId = null;
    let exitPrice = close;
    let hardResult = null;

    if (enabledExits.has("EXIT_STOP_LOSS") && stopLoss) {
      if ((trade.type === "BUY" && low <= stopLoss) || (trade.type === "SELL" && high >= stopLoss)) {
        exitRuleId = "EXIT_STOP_LOSS";
        exitReason = "Stop Loss reached";
        exitPrice = stopLoss;
        hardResult = "LOST";
      }
    }

    if (!exitReason && enabledExits.has("EXIT_TAKE_PROFIT") && takeProfit) {
      if ((trade.type === "BUY" && high >= takeProfit) || (trade.type === "SELL" && low <= takeProfit)) {
        exitRuleId = "EXIT_TAKE_PROFIT";
        exitReason = "Take Profit target reached";
        exitPrice = takeProfit;
        hardResult = "WON";
      }
    }

    if (!exitReason && enabledExits.has("EXIT_TRAILING_STOP") && rules.trailingStopPct > 0) {
      const trailFactor = rules.trailingStopPct / 100;
      const inProfit =
        trade.type === "BUY"
          ? nextPeak > entry * (1 + trailFactor)
          : nextPeak < entry * (1 - trailFactor);
      const pulledBack =
        trade.type === "BUY"
          ? close <= nextPeak * (1 - trailFactor)
          : close >= nextPeak * (1 + trailFactor);

      if (inProfit && pulledBack) {
        exitRuleId = "EXIT_TRAILING_STOP";
        exitReason = `Trailing Stop (${rules.trailingStopPct}%) triggered to lock profit`;
        exitPrice = close;
      }
    }

    if (!exitReason && enabledExits.has("EXIT_REVERSE_SIGNAL") && latestSignal) {
      const opposite =
        (trade.type === "BUY" && latestSignal.type === "SELL") ||
        (trade.type === "SELL" && latestSignal.type === "BUY");
      if (opposite) {
        exitRuleId = "EXIT_REVERSE_SIGNAL";
        exitReason = `Opposite ${latestSignal.type} signal detected`;
        exitPrice = close;
      }
    }

    if (!exitReason && enabledExits.has("EXIT_RSI_EXTREME") && rsi14 !== null) {
      if ((trade.type === "BUY" && rsi14 >= 75) || (trade.type === "SELL" && rsi14 <= 25)) {
        exitRuleId = "EXIT_RSI_EXTREME";
        exitReason = `RSI extreme (${rsi14.toFixed(1)}) — good zone to lock profit`;
        exitPrice = close;
      }
    }

    if (!exitReason) continue;

    // Cooldown for non-auto-closed exit alerts so we don't spam every 5 seconds
    const lastAlert = lastExitAlertTime.get(trade.id) || 0;
    if (!rules.autoCloseOnExit && Date.now() - lastAlert < 60_000) continue;
    lastExitAlertTime.set(trade.id, Date.now());

    let closedTrade = null;
    if (rules.autoCloseOnExit) {
      try {
        closedTrade = await closePaperTrade({
          tradeId: trade.id,
          exitPrice,
          result: hardResult,
          reason: exitReason
        });
        tradeHighWaterMark.delete(trade.id);
        io.emit("paperTrade:update", closedTrade);
      } catch (err) {
        logger.error(`Auto-exit failed for trade #${trade.id}: ${err.message}`);
      }
    }

    const estPnl =
      closedTrade?.profitLoss != null
        ? Number(closedTrade.profitLoss)
        : trade.type === "BUY"
        ? (exitPrice - entry) * Number(trade.quantity)
        : (entry - exitPrice) * Number(trade.quantity);

    const alertPayload = {
      id: `exit-${trade.id}-${Date.now()}`,
      action: "EXIT",
      tradeId: trade.id,
      tradeSide: trade.type,
      symbol: dbSymbol.name,
      price: exitPrice,
      profitLoss: Number(estPnl.toFixed(2)),
      autoClosed: Boolean(closedTrade),
      matchedRuleIds: [exitRuleId],
      matchedRules: [exitReason],
      message: closedTrade
        ? `EXIT Auto-Closed #${trade.id} (${dbSymbol.name}): ${exitReason} · P/L ${estPnl >= 0 ? "+" : ""}$${estPnl.toFixed(2)}`
        : `EXIT Alert for #${trade.id} (${dbSymbol.name}): ${exitReason} · Est P/L ${estPnl >= 0 ? "+" : ""}$${estPnl.toFixed(2)}`,
      timestamp: new Date().toISOString()
    };

    io.emit("bot:tradeAlert", alertPayload);
    io.emit("alert:new", {
      type: estPnl >= 0 ? "SUCCESS" : "DANGER",
      message: alertPayload.message
    });
    emitted.push(alertPayload);
  }

  return emitted;
}

async function emitTestBotAlert(io, { action = "BUY", symbol = "BTCUSDT" } = {}) {
  const normalizedSymbol = String(symbol || "BTCUSDT").toUpperCase();
  const normalizedAction = ["BUY", "SELL", "EXIT"].includes(String(action).toUpperCase())
    ? String(action).toUpperCase()
    : "BUY";

  const dbSymbol = await prisma.symbol.findUnique({ where: { name: normalizedSymbol } });
  const latestCandle = dbSymbol
    ? await prisma.candle.findFirst({ where: { symbolId: dbSymbol.id }, orderBy: { openTime: "desc" } })
    : null;
  const price = latestCandle ? Number(latestCandle.close) : 50000;

  let payload;
  if (normalizedAction === "EXIT") {
    const openTrade = dbSymbol
      ? await prisma.paperTrade.findFirst({ where: { symbolId: dbSymbol.id, status: "OPEN" } })
      : null;

    payload = {
      id: `test-exit-${Date.now()}`,
      action: "EXIT",
      isTest: true,
      tradeId: openTrade?.id || null,
      tradeSide: openTrade?.type || "BUY",
      symbol: normalizedSymbol,
      price,
      profitLoss: 42.5,
      autoClosed: false,
      matchedRuleIds: ["EXIT_TRAILING_STOP", "EXIT_TAKE_PROFIT"],
      matchedRules: ["Trailing Stop Profit Lock", "Take Profit Zone Reached"],
      message: `EXIT Alert on ${normalizedSymbol} at $${price.toFixed(2)} — Trailing Stop & Profit Zone reached`,
      timestamp: new Date().toISOString()
    };
  } else {
    const sl = Number((normalizedAction === "BUY" ? price * 0.99 : price * 1.01).toFixed(2));
    const tp = Number((normalizedAction === "BUY" ? price * 1.02 : price * 0.98).toFixed(2));
    payload = {
      id: `test-${normalizedAction.toLowerCase()}-${Date.now()}`,
      action: normalizedAction,
      isTest: true,
      symbol: normalizedSymbol,
      interval: "1m",
      price,
      stopLoss: sl,
      takeProfit: tp,
      confidence: 86,
      matchedRuleIds: ["EMA_TREND", "MACD_CROSS", "VOLUME_SPIKE"],
      matchedRules: [
        normalizedAction === "BUY" ? "EMA 20/50 Bullish Trend" : "EMA 20/50 Bearish Trend",
        normalizedAction === "BUY" ? "MACD Bullish Momentum" : "MACD Bearish Momentum",
        "Volume Surge"
      ],
      message: `${normalizedAction} Alert on ${normalizedSymbol} at $${price.toFixed(2)} — 3 rules aligned`,
      timestamp: new Date().toISOString()
    };
  }

  if (io) {
    io.emit("bot:tradeAlert", payload);
    io.emit("alert:new", { type: "SIGNAL", message: payload.message });
  }
  return payload;
}

module.exports = {
  ENTRY_RULE_OPTIONS,
  EXIT_RULE_OPTIONS,
  DEFAULT_BOT_RULES,
  getBotRules,
  saveBotRules,
  evaluateRealtimeBuySellAlerts,
  evaluateRealtimeExitAlerts,
  emitTestBotAlert
};
