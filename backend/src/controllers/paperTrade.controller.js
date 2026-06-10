const {
  openPaperTrade,
  closePaperTrade,
  listPaperTrades,
  getTradeJournal,
  getOrCreatePaperAccount
} = require("../services/paperTrade.service");
const { success, error } = require("../utils/response");

async function getPaperTrades(req, res) {
  try {
    const trades = await listPaperTrades(req.user?.id || null);
    return success(res, trades);
  } catch (err) {
    return error(res, err.message);
  }
}

async function createPaperTrade(req, res) {
  try {
    const trade = await openPaperTrade({ ...req.body, userId: req.user?.id || null });
    req.app.get("io")?.emit("paperTrade:update", trade);
    return success(res, trade, "Paper trade opened");
  } catch (err) {
    return error(res, err.message, 400);
  }
}

async function updatePaperTradeClose(req, res) {
  try {
    const trade = await closePaperTrade({
      tradeId: req.params.id,
      exitPrice: req.body.exitPrice,
      reason: req.body.reason || "Manual close"
    });
    req.app.get("io")?.emit("paperTrade:update", trade);
    return success(res, trade, "Paper trade closed");
  } catch (err) {
    return error(res, err.message, 400);
  }
}

async function getJournal(req, res) {
  try {
    return success(res, await getTradeJournal(req.user?.id || null));
  } catch (err) {
    return error(res, err.message);
  }
}

async function getAccount(req, res) {
  try {
    return success(res, await getOrCreatePaperAccount(req.user?.id || null));
  } catch (err) {
    return error(res, err.message);
  }
}

module.exports = {
  getPaperTrades,
  createPaperTrade,
  updatePaperTradeClose,
  getJournal,
  getAccount
};
