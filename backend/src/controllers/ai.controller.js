const { prisma } = require("../config/db");
const {
  chatWithTradingBot,
  generateMarketBrief,
  generateTradeCoachReview,
  generateBacktestReview,
  updateGeminiConfig,
  getGeminiStatus
} = require("../services/gemini.service");
const { success, error } = require("../utils/response");

async function status(req, res) {
  try {
    const logsCount = await prisma.aiAnalysisLog.count();
    return success(res, { ...getGeminiStatus(), logsCount });
  } catch (err) {
    return error(res, err.message);
  }
}

async function chat(req, res) {
  try {
    const { message, previousInteractionId, symbol, interval } = req.body;
    const data = await chatWithTradingBot({
      message,
      previousInteractionId: previousInteractionId || null,
      symbol: symbol || "BTCUSDT",
      interval: interval || "1m",
      user: req.user || null
    });
    return success(res, data, "AI response generated");
  } catch (err) {
    return error(res, err.message, 400);
  }
}

async function marketBrief(req, res) {
  try {
    const { symbol, interval } = req.body;
    const data = await generateMarketBrief({
      symbol: symbol || "BTCUSDT",
      interval: interval || "1m",
      userId: req.user?.id || null
    });
    return success(res, data, "Market brief generated");
  } catch (err) {
    return error(res, err.message, 400);
  }
}

async function tradeCoach(req, res) {
  try {
    const data = await generateTradeCoachReview({
      userId: req.user?.id || null,
      user: req.user || null
    });
    return success(res, data, "Trade coach review generated");
  } catch (err) {
    return error(res, err.message, 400);
  }
}

async function backtestReview(req, res) {
  try {
    const { result, params } = req.body;
    if (!result) return error(res, "Backtest result is required", 400);
    const data = await generateBacktestReview({ backtestResult: result, params });
    return success(res, data, "Backtest review generated");
  } catch (err) {
    return error(res, err.message, 400);
  }
}

async function updateKey(req, res) {
  try {
    const { apiKey, model } = req.body;
    if (!apiKey && !model) return error(res, "Provide apiKey or model to update", 400);
    const updated = updateGeminiConfig({ apiKey, model });
    return success(res, updated, "Gemini AI configuration updated");
  } catch (err) {
    return error(res, err.message, 400);
  }
}

async function getLogs(req, res) {
  try {
    const logs = await prisma.aiAnalysisLog.findMany({
      where: req.user && req.user.level < 3 ? { userId: req.user.id } : {},
      orderBy: { createdAt: "desc" },
      take: 30,
      include: {
        signal: { include: { symbol: true } },
        user: { select: { id: true, name: true, email: true, role: true, level: true } }
      }
    });
    return success(res, logs);
  } catch (err) {
    return error(res, err.message);
  }
}

module.exports = {
  status,
  chat,
  marketBrief,
  tradeCoach,
  backtestReview,
  updateKey,
  getLogs
};
