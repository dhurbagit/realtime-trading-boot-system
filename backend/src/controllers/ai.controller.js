const { prisma } = require("../config/db");
const {
  chatWithTradingBot,
  generateMarketBrief,
  generateTradeCoachReview,
  generateBacktestReview,
  generatePineScriptWithAi,
  critiqueTradingIdea,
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
    const { message, previousInteractionId, symbol, interval, region } = req.body;
    const data = await chatWithTradingBot({
      message,
      previousInteractionId: previousInteractionId || null,
      symbol: symbol || "BTCUSDT",
      interval: interval || "1m",
      region: region || null,
      user: req.user || null
    });
    return success(res, data, "AI response generated");
  } catch (err) {
    return error(res, err.message, 400);
  }
}

async function marketBrief(req, res) {
  try {
    const { symbol, interval, region } = req.body;
    const data = await generateMarketBrief({
      symbol: symbol || "BTCUSDT",
      interval: interval || "1m",
      region: region || null,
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

async function generatePine(req, res) {
  try {
    const data = await generatePineScriptWithAi(req.body || {});
    return success(res, data, "Pine Script generated with Gemini");
  } catch (err) {
    return error(res, err.message, 400);
  }
}

async function critiqueIdea(req, res) {
  try {
    const idea = await prisma.tradingIdea.findUnique({
      where: { id: Number(req.params.id) },
      include: { symbol: true }
    });
    if (!idea) return error(res, "Trading idea not found", 404);
    const data = await critiqueTradingIdea({ idea });
    return success(res, data, "Gemini critique generated");
  } catch (err) {
    return error(res, err.message, 400);
  }
}

module.exports = {
  status,
  chat,
  marketBrief,
  tradeCoach,
  backtestReview,
  generatePine,
  critiqueIdea,
  updateKey,
  getLogs
};
