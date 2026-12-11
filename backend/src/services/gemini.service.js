const fs = require("fs");
const path = require("path");
const { GoogleGenAI } = require("@google/genai");
const { prisma } = require("../config/db");
const { getRegion } = require("../config/regions");
const { calculateIndicators } = require("./indicator.service");
const { getAnalyticsSummary } = require("./analytics.service");
const { getOrCreatePaperAccount } = require("./paperTrade.service");
const { getSettings } = require("./settings.service");
const { logger } = require("../utils/logger");

const DEFAULT_PRIMARY_MODEL = "gemini-4-hydrogen";
const DEFAULT_FALLBACK_MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];
const ALLOWED_MODELS = [
  "gemini-4-hydrogen",
  "gemini-4-neon",
  "gemini-4-carbon",
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite"
];

const TRADING_COPILOT_SYSTEM_INSTRUCTION = `You are CandleMind AI, a friendly, clear, beginner-accessible paper-trading assistant embedded inside the Real-Time Trading Tracking Bot web app.

Guidelines:
- Explain technical indicators (EMA20, EMA50, EMA200, RSI14, MACD, ATR14, Bollinger Bands, volume) and trading signals in plain, easy-to-understand English.
- Base your answers on the live market, indicator, signal, paper-account, and trade data provided in the context.
- Keep answers structured, concise, and immediately useful for making paper-trading decisions (use short bullet points where helpful).
- SAFETY RULES:
  1. This is a paper-trading (demo) system only — never tell the user you placed a real-money order.
  2. Never guarantee profit or financial returns.
  3. Always mention key invalidation/risk levels (stop loss, position sizing, risk-reward ratio) when discussing a setup.`;

function getApiKey() {
  return (process.env.GEMINI_API_KEY || "").trim();
}

function maskApiKey(key) {
  if (!key) return null;
  if (key.length <= 10) return "****";
  return `${key.slice(0, 7)}...${key.slice(-4)}`;
}

function getModelChain() {
  const configuredPrimary = (process.env.GEMINI_MODEL || DEFAULT_PRIMARY_MODEL).trim();
  const configuredFallbacks = (process.env.GEMINI_FALLBACK_MODELS || DEFAULT_FALLBACK_MODELS.join(","))
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean);

  return [...new Set([configuredPrimary, ...configuredFallbacks])];
}

function createClient() {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured. Set it in backend/.env or Settings.");
  }
  return new GoogleGenAI({ apiKey, httpOptions: { timeout: 25000 } });
}

function isRetryableError(err) {
  const status = err?.status || err?.statusCode;
  const msg = String(err?.message || "").toLowerCase();
  return (
    status === 429 ||
    status === 503 ||
    status === 500 ||
    msg.includes("high demand") ||
    msg.includes("rate limit") ||
    msg.includes("too_many_requests") ||
    msg.includes("service_unavailable") ||
    msg.includes("overloaded") ||
    msg.includes("timeout") ||
    msg.includes("aborted")
  );
}

async function runGeminiInteraction({
  input,
  systemInstruction = TRADING_COPILOT_SYSTEM_INSTRUCTION,
  previousInteractionId = null,
  preferredModel = null
}) {
  const client = createClient();
  const chain = preferredModel ? [preferredModel, ...getModelChain().filter((m) => m !== preferredModel)] : getModelChain();

  let lastError = null;

  for (const model of chain) {
    try {
      const payload = {
        model,
        input,
        system_instruction: systemInstruction
      };

      if (previousInteractionId) {
        payload.previous_interaction_id = previousInteractionId;
      }

      const interaction = await client.interactions.create(payload);
      const text = (interaction.output_text || "").trim();

      if (!text) {
        throw new Error(`Empty response returned by ${model}`);
      }

      return {
        text,
        model,
        interactionId: interaction.id || null
      };
    } catch (err) {
      lastError = err;
      logger.error(`Gemini interaction failed on ${model}: ${err.message}`);

      // If previousInteractionId fails (e.g. model switched or expired), retry once without it on next model
      if (previousInteractionId && !isRetryableError(err)) {
        previousInteractionId = null;
      }

      if (!isRetryableError(err) && model === chain[chain.length - 1]) {
        throw err;
      }
    }
  }

  throw new Error(lastError?.message || "All Gemini models failed to respond");
}

async function buildLiveTradingContext({ userId = null, symbol = "BTCUSDT", interval = "1m" }) {
  const normalizedSymbol = String(symbol || "BTCUSDT").toUpperCase();

  const [dbSymbol, latestSignals, account, recentTrades, settings, analytics] = await Promise.all([
    prisma.symbol.findUnique({ where: { name: normalizedSymbol } }),
    prisma.signal.findMany({
      orderBy: { createdAt: "desc" },
      take: 6,
      include: { symbol: true }
    }),
    getOrCreatePaperAccount(userId).catch(() => null),
    prisma.paperTrade.findMany({
      where: userId ? { userId } : {},
      orderBy: { openedAt: "desc" },
      take: 10,
      include: { symbol: true }
    }),
    getSettings(userId).catch(() => null),
    getAnalyticsSummary(userId).catch(() => null)
  ]);

  let latestCandle = null;
  let indicators = null;

  if (dbSymbol) {
    const candles = await prisma.candle.findMany({
      where: { symbolId: dbSymbol.id, interval },
      orderBy: { openTime: "desc" },
      take: 250
    });

    if (candles.length) {
      const chronological = candles.reverse().map((c) => ({
        openTime: c.openTime,
        open: Number(c.open),
        high: Number(c.high),
        low: Number(c.low),
        close: Number(c.close),
        volume: Number(c.volume)
      }));
      latestCandle = chronological[chronological.length - 1];
      indicators = calculateIndicators(chronological);
    }
  }

  return {
    symbol: normalizedSymbol,
    interval,
    latestCandle,
    indicators,
    latestSignals: latestSignals.map((s) => ({
      id: s.id,
      symbol: s.symbol?.name,
      interval: s.interval,
      type: s.type,
      strength: s.strength,
      confidence: s.confidence,
      entryPrice: Number(s.entryPrice),
      stopLoss: s.stopLoss ? Number(s.stopLoss) : null,
      takeProfit: s.takeProfit ? Number(s.takeProfit) : null,
      riskReward: s.riskReward ? Number(s.riskReward) : null,
      status: s.status,
      reason: s.reason
    })),
    account: account
      ? {
          balance: Number(account.balance),
          equity: Number(account.equity),
          totalProfit: Number(account.totalProfit),
          totalLoss: Number(account.totalLoss),
          winCount: account.winCount,
          lossCount: account.lossCount
        }
      : null,
    recentTrades: recentTrades.map((t) => ({
      id: t.id,
      symbol: t.symbol?.name,
      type: t.type,
      status: t.status,
      entryPrice: Number(t.entryPrice),
      exitPrice: t.exitPrice ? Number(t.exitPrice) : null,
      quantity: Number(t.quantity),
      stopLoss: t.stopLoss ? Number(t.stopLoss) : null,
      takeProfit: t.takeProfit ? Number(t.takeProfit) : null,
      profitLoss: t.profitLoss !== null ? Number(t.profitLoss) : null,
      result: t.result,
      reason: t.reason
    })),
    settings: settings
      ? {
          symbol: settings.symbol,
          interval: settings.interval,
          riskPerTrade: Number(settings.riskPerTrade),
          maxOpenTrades: settings.maxOpenTrades,
          isEnabled: settings.isEnabled,
          paperTradingOnly: settings.paperTradingOnly,
          aiExplanationEnabled: settings.aiExplanationEnabled
        }
      : null,
    analytics
  };
}

function extractTradeAction(rawText, context) {
  const tagRegex = /\[TRADE_ACTION:\s*(BUY|SELL|HOLD)(?:\s*\|\s*CONFIDENCE:\s*(\d+))?(?:\s*\|\s*SL:\s*([\d.]+))?(?:\s*\|\s*TP:\s*([\d.]+))?\s*\]/i;
  const match = String(rawText || "").match(tagRegex);
  const cleanText = String(rawText || "").replace(tagRegex, "").trim();

  const price = context.latestCandle?.close ?? null;
  const matchedSignal =
    context.latestSignals?.find((s) => s.symbol === context.symbol) || context.latestSignals?.[0] || null;

  let recommendation = match ? match[1].toUpperCase() : null;
  if (!recommendation) {
    if (matchedSignal && ["BUY", "SELL"].includes(matchedSignal.type)) {
      recommendation = matchedSignal.type;
    } else if (/\b(good to buy|consider buying|bullish buy|lean buy|recommend buy)\b/i.test(cleanText)) {
      recommendation = "BUY";
    } else if (/\b(good to sell|consider selling|bearish sell|lean sell|recommend sell)\b/i.test(cleanText)) {
      recommendation = "SELL";
    } else {
      recommendation = "HOLD";
    }
  }

  const confidence = match?.[2] ? Number(match[2]) : matchedSignal?.confidence ?? 55;
  const entryPrice = price ? Number(price) : matchedSignal?.entryPrice ?? null;
  const parsedSl = match?.[3] ? Number(match[3]) : null;
  const parsedTp = match?.[4] ? Number(match[4]) : null;

  const stopLoss =
    parsedSl && parsedSl > 0
      ? parsedSl
      : entryPrice
      ? Number((recommendation === "SELL" ? entryPrice * 1.01 : entryPrice * 0.99).toFixed(4))
      : null;

  const takeProfit =
    parsedTp && parsedTp > 0
      ? parsedTp
      : entryPrice
      ? Number((recommendation === "SELL" ? entryPrice * 0.98 : entryPrice * 1.02).toFixed(4))
      : null;

  const balance = Number(context.account?.balance ?? 10000);
  const riskPct = Number(context.settings?.riskPerTrade ?? 1) / 100;
  const riskDist = entryPrice && stopLoss ? Math.abs(entryPrice - stopLoss) : 0;
  const suggestedQuantity =
    riskDist > 0 && balance > 0
      ? Number(Math.max(0.001, Math.min((balance * riskPct) / riskDist, balance / (entryPrice || 1))).toFixed(4))
      : 0.01;

  return {
    cleanText,
    tradeAction: {
      recommendation,
      symbol: context.symbol,
      interval: context.interval,
      entryPrice,
      stopLoss,
      takeProfit,
      suggestedQuantity,
      confidence
    }
  };
}

async function chatWithTradingBot({
  message,
  previousInteractionId = null,
  symbol = "BTCUSDT",
  interval = "1m",
  region = null,
  user = null
}) {
  if (!message || !String(message).trim()) {
    throw new Error("Message is required");
  }

  const context = await buildLiveTradingContext({
    userId: user?.id || null,
    symbol,
    interval
  });
  const activeRegion = getRegion(region || context.settings?.region || "GLOBAL");

  const prompt = `Live Bot Context (Paper Trading Mode Only):
User: ${user ? `${user.name} (${user.role}, Level ${user.level})` : "Guest"}
Selected World Region: ${activeRegion.name} (${activeRegion.code}) · Timezone: ${activeRegion.timezone} · Local Currency: ${activeRegion.currency} (~${activeRegion.usdRate} per 1 USD) · Feed: ${activeRegion.exchangeLabel}
Regional Note: ${activeRegion.marketNote}
Focused Market: ${context.symbol} (${context.interval})
Latest Candle: ${context.latestCandle ? JSON.stringify(context.latestCandle) : "No candles stored yet"}
Technical Indicators: ${context.indicators ? JSON.stringify(context.indicators) : "Unavailable"}
Latest Signals: ${JSON.stringify(context.latestSignals)}
Paper Account: ${JSON.stringify(context.account)}
Recent Paper Trades: ${JSON.stringify(context.recentTrades.slice(0, 6))}
Bot Settings: ${JSON.stringify(context.settings)}
Analytics Summary: ${JSON.stringify(context.analytics)}

User Question:
${String(message).trim()}

IMPORTANT FORMATTING RULE:
At the very end of your response, on its own last line, ALWAYS append a structured action tag for the app's Buy/Sell UI buttons using this exact format (choose BUY if bullish setup looks favorable, SELL if bearish setup looks favorable, or HOLD if mixed/unclear):
[TRADE_ACTION: BUY|SELL|HOLD | CONFIDENCE: 0-100 | SL: number | TP: number]`;

  const result = await runGeminiInteraction({
    input: prompt,
    previousInteractionId
  });

  const { cleanText, tradeAction } = extractTradeAction(result.text, context);

  return {
    reply: cleanText,
    model: result.model,
    interactionId: result.interactionId,
    tradeAction,
    contextSummary: {
      symbol: context.symbol,
      interval: context.interval,
      region: activeRegion.code,
      price: context.latestCandle?.close ?? null,
      balance: context.account?.balance ?? null,
      openTrades: context.analytics?.openTrades ?? 0
    }
  };
}

async function generateMarketBrief({ symbol = "BTCUSDT", interval = "1m", region = null, userId = null }) {
  const context = await buildLiveTradingContext({ userId, symbol, interval });
  const activeRegion = getRegion(region || context.settings?.region || "GLOBAL");

  const prompt = `Create a friendly, scannable Live Market Brief for a paper trader in ${activeRegion.name} (${activeRegion.timezone}, local currency ${activeRegion.currency} at ~${activeRegion.usdRate}/USD) watching ${context.symbol} on the ${context.interval} chart via ${activeRegion.exchangeLabel}.

Live Data:
- Latest Candle: ${JSON.stringify(context.latestCandle)}
- Indicators: ${JSON.stringify(context.indicators)}
- Recent Signals: ${JSON.stringify(context.latestSignals.filter((s) => s.symbol === context.symbol).slice(0, 3))}
- Paper Account Balance: ${context.account ? context.account.balance : 10000} USDT
- User Risk Per Trade Setting: ${context.settings?.riskPerTrade ?? 1}%

Structure your brief with:
1. **Market Mood** (1 line: Bullish / Bearish / Sideways & why, showing approximate price in both USD and ${activeRegion.currency})
2. **Indicator Snapshot** (plain-English takeaway of EMA trend, RSI, MACD, Bollinger/ATR)
3. **Friendly Trade Watchlist** (what to watch for before opening a paper trade, including Stop Loss / Take Profit discipline)
4. **Regional & Risk Reminder** (short reminder tailored to ${activeRegion.shortName} paper trading)

At the very end on its own last line, ALWAYS append:
[TRADE_ACTION: BUY|SELL|HOLD | CONFIDENCE: 0-100 | SL: number | TP: number]`;

  const result = await runGeminiInteraction({ input: prompt });
  const { cleanText, tradeAction } = extractTradeAction(result.text, context);

  return {
    symbol: context.symbol,
    interval: context.interval,
    region: activeRegion.code,
    price: context.latestCandle?.close ?? null,
    brief: cleanText,
    tradeAction,
    model: result.model,
    generatedAt: new Date().toISOString()
  };
}

async function generateTradeCoachReview({ userId = null, user = null }) {
  const context = await buildLiveTradingContext({ userId });

  const prompt = `You are coaching ${user?.name || "a trader"} (${user?.role || "TRADER"}, Level ${user?.level ?? 1}) on their paper-trading performance.

Account & Performance Data:
- Paper Account: ${JSON.stringify(context.account)}
- Analytics Summary: ${JSON.stringify(context.analytics)}
- Recent Paper Trades: ${JSON.stringify(context.recentTrades)}
- Current Bot Settings: ${JSON.stringify(context.settings)}

Provide a friendly, encouraging coaching report with:
1. **Performance Highlights** (what they are doing well)
2. **Areas to Improve** (risk sizing, win/loss patterns, stop-loss discipline)
3. **3 Concrete Next Steps** tailored to their current settings and paper balance`;

  const result = await runGeminiInteraction({ input: prompt });
  return {
    review: result.text,
    model: result.model,
    analytics: context.analytics,
    generatedAt: new Date().toISOString()
  };
}

async function generateBacktestReview({ backtestResult, params }) {
  const prompt = `Explain this paper-trading strategy backtest in friendly, easy-to-understand terms:
Parameters: ${JSON.stringify(params || {})}
Backtest Result: ${JSON.stringify(backtestResult || {})}

Include:
1. **Verdict** (Is this strategy looking healthy, risky, or needs tuning?)
2. **Key Metrics Explained** (Win Rate, P/L, Max Drawdown, Avg Profit vs Avg Loss)
3. **Practical Tuning Tips** (what timeframe, risk %, or confirmation filter to test next in paper mode)`;

  const result = await runGeminiInteraction({ input: prompt });
  return {
    review: result.text,
    model: result.model,
    generatedAt: new Date().toISOString()
  };
}

function updateEnvKeyValue(envPath, key, value) {
  let content = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf8") : "";
  const escapedLine = `${key}="${String(value).replace(/"/g, '\\"')}"`;
  const regex = new RegExp(`^${key}=.*$`, "m");

  if (regex.test(content)) {
    content = content.replace(regex, escapedLine);
  } else {
    content = `${content.trimEnd()}\n${escapedLine}\n`;
  }

  fs.writeFileSync(envPath, content, "utf8");
}

function updateGeminiConfig({ apiKey, model }) {
  const envPath = path.resolve(__dirname, "../../.env");

  if (apiKey && String(apiKey).trim()) {
    const trimmedKey = String(apiKey).trim();
    process.env.GEMINI_API_KEY = trimmedKey;
    updateEnvKeyValue(envPath, "GEMINI_API_KEY", trimmedKey);
  }

  if (model && String(model).trim()) {
    const trimmedModel = String(model).trim();
    if (!ALLOWED_MODELS.includes(trimmedModel)) {
      throw new Error(`Unsupported model. Choose one of: ${ALLOWED_MODELS.join(", ")}`);
    }
    process.env.GEMINI_MODEL = trimmedModel;
    updateEnvKeyValue(envPath, "GEMINI_MODEL", trimmedModel);
  }

  return getGeminiStatus();
}

function getGeminiStatus() {
  const key = getApiKey();
  return {
    configured: Boolean(key),
    provider: "Google Gemini (@google/genai Interactions API)",
    maskedKey: maskApiKey(key),
    primaryModel: (process.env.GEMINI_MODEL || DEFAULT_PRIMARY_MODEL).trim(),
    fallbackModels: getModelChain().slice(1),
    availableModels: ALLOWED_MODELS
  };
}

async function generatePineScriptWithAi({ prompt: userRequest, symbol = "BTCUSDT", interval = "1m" }) {
  if (!userRequest || !String(userRequest).trim()) {
    throw new Error("Describe the Pine Script indicator or strategy you want");
  }

  const prompt = `Write a clean TradingView Pine Script v5 strategy for ${symbol} (${interval}) based on this trader request:
"${String(userRequest).trim()}"

Requirements:
- Start with //@version=5 and strategy(...)
- Include readable input parameters (fast/slow EMA or RSI or MACD or Bollinger, plus stopLossPct and takeProfitPct).
- Output ONLY valid Pine Script v5 code (no markdown fences) so it drops directly into the Pine Script editor and backtester.`;

  const result = await runGeminiInteraction({ input: prompt });
  const cleaned = result.text.replace(/^```[\w-]*\n?/gm, "").replace(/```$/gm, "").trim();
  return { code: cleaned, model: result.model };
}

async function critiqueTradingIdea({ idea }) {
  const prompt = `Review this community crypto trading idea in a friendly, constructive, risk-aware way (paper trading only):
Symbol: ${idea.symbol?.name || idea.symbol}
Timeframe: ${idea.interval}
Bias: ${idea.bias}
Title: ${idea.title}
Entry: ${idea.entryPrice ?? "N/A"} | Stop Loss: ${idea.stopLoss ?? "N/A"} | Take Profit: ${idea.takeProfit ?? "N/A"}
Trader Analysis: ${idea.analysis}

Give:
1. **Strengths** of this setup
2. **Risk & Invalidation Check** (R:R ratio & weak spots)
3. **One Friendly Improvement Tip**`;

  const result = await runGeminiInteraction({ input: prompt });
  return { critique: result.text, model: result.model };
}

module.exports = {
  runGeminiInteraction,
  chatWithTradingBot,
  generateMarketBrief,
  generateTradeCoachReview,
  generateBacktestReview,
  generatePineScriptWithAi,
  critiqueTradingIdea,
  updateGeminiConfig,
  getGeminiStatus
};
