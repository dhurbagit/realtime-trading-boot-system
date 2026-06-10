const { prisma } = require("../config/db");
const { explainSignal } = require("../services/aiAnalysis.service");
const { success, error } = require("../utils/response");

async function getLatestSignals(req, res) {
  try {
    const signals = await prisma.signal.findMany({
      orderBy: { createdAt: "desc" },
      take: 25,
      include: { symbol: true }
    });

    return success(res, signals);
  } catch (err) {
    return error(res, err.message);
  }
}

async function analyzeSignal(req, res) {
  try {
    const analysis = await explainSignal(req.params.id, req.user?.id || null);
    return success(res, analysis, "AI explanation generated");
  } catch (err) {
    return error(res, err.message, 400);
  }
}

module.exports = { getLatestSignals, analyzeSignal };
