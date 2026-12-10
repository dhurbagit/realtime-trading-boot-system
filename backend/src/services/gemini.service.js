const fs = require("fs");
const path = require("path");
const { GoogleGenAI } = require("@google/genai");
const { prisma } = require("../config/db");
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

async function chatWithTradingBot({ message, previousInteractionId = null, symbol = "BTCUSDT", interval = "1m", user = null }) {
  if (!message || !String(message).trim()) {
    throw new Error("Message is required");
  }

  const context = await buildLiveTradingContext({
    userId: user?.id || null,
    symbol,
    interval
  });

  const prompt = `Live Bot Context (Paper Trading Mode Only):
User: ${user ? `${user.name} (${user.role}, Level ${user.level})` : "Guest"}
Focused Market: ${context.symbol} (${context.interval})
Latest Candle: ${context.latestCandle ? JSON.stringify(context.latestCandle) : "No candles stored yet"}
Technical Indicators: ${context.indicators ? JSON.stringify(context.indicators) : "Unavailable"}
Latest Signals: ${JSON.stringify(context.latestSignals)}
Paper Account: ${JSON.stringify(context.account)}
Recent Paper Trades: ${JSON.stringify(context.recentTrades.slice(0, 6))}
Bot Settings: ${JSON.stringify(context.settings)}
Analytics Summary: ${JSON.stringify(context.analytics)}

User Question:
${String(message).trim()}`;

  const result = await runGeminiInteraction({
    input: prompt,
    previousInteractionId
  });

  return {
    reply: result.text,
    model: result.model,
    interactionId: result.interactionId,
    contextSummary: {
      symbol: context.symbol,
      interval: context.interval,
      price: context.latestCandle?.close ?? null,
      balance: context.account?.balance ?? null,
      openTrades: context.analytics?.openTrades ?? 0
    }
  };
}

async function generateMarketBrief({ symbol = "BTCUSDT", interval = "1m", userId = null }) {
  const context = await buildLiveTradingContext({ userId, symbol, interval });

  const prompt = `Create a friendly, scannable Live Market Brief for a paper trader watching ${context.symbol} on the ${context.interval} chart.

Live Data:
- Latest Candle: ${JSON.stringify(context.latestCandle)}
- Indicators: ${JSON.stringify(context.indicators)}
- Recent Signals: ${JSON.stringify(context.latestSignals.filter((s) => s.symbol === context.symbol).slice(0, 3))}
- Paper Account Balance: ${context.account ? context.account.balance : 10000} USDT
- User Risk Per Trade Setting: ${context.settings?.riskPerTrade ?? 1}%

Structure your brief with:
1. **Market Mood** (1 line: Bullish / Bearish / Sideways & why)
2. **Indicator Snapshot** (plain-English takeaway of EMA trend, RSI, MACD, Bollinger/ATR)
3. **Friendly Trade Watchlist** (what to watch for before opening a paper trade, including Stop Loss / Take Profit discipline)
4. **Risk Reminder** (short, clear paper-trading reminder)`;

  const result = await runGeminiInteraction({ input: prompt });
  return {
    symbol: context.symbol,
    interval: context.interval,
    price: context.latestCandle?.close ?? null,
    brief: result.text,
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

module.exports = {
  runGeminiInteraction,
  chatWithTradingBot,
  generateMarketBrief,
  generateTradeCoachReview,
  generateBacktestReview,
  updateGeminiConfig,
  getGeminiStatus
};
