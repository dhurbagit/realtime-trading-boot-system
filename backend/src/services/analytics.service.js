const { prisma } = require("../config/db");

async function getAnalyticsSummary(userId = null) {
  const tradeWhere = userId ? { userId } : {};
  const signalStart = new Date();
  signalStart.setHours(0, 0, 0, 0);

  const [trades, signalsToday, latestStrongSignal] = await Promise.all([
    prisma.paperTrade.findMany({ where: tradeWhere, include: { signal: true, symbol: true } }),
    prisma.signal.count({ where: { createdAt: { gte: signalStart } } }),
    prisma.signal.findFirst({ where: { strength: "STRONG" }, orderBy: { createdAt: "desc" }, include: { symbol: true } })
  ]);

  const closedTrades = trades.filter((trade) => trade.status === "CLOSED");
  const openTrades = trades.filter((trade) => trade.status === "OPEN");
  const wins = closedTrades.filter((trade) => Number(trade.profitLoss || 0) > 0);
  const profitLosses = closedTrades.map((trade) => Number(trade.profitLoss || 0));
  const totalProfitLoss = profitLosses.reduce((sum, value) => sum + value, 0);
  const riskRewards = trades.map((trade) => Number(trade.signal?.riskReward || 0)).filter(Boolean);

  return {
    totalTrades: trades.length,
    openTrades: openTrades.length,
    closedTrades: closedTrades.length,
    winRate: closedTrades.length ? Number(((wins.length / closedTrades.length) * 100).toFixed(2)) : 0,
    totalProfitLoss: Number(totalProfitLoss.toFixed(8)),
    bestTrade: profitLosses.length ? Math.max(...profitLosses) : 0,
    worstTrade: profitLosses.length ? Math.min(...profitLosses) : 0,
    averageRiskReward: riskRewards.length ? Number((riskRewards.reduce((sum, value) => sum + value, 0) / riskRewards.length).toFixed(2)) : 0,
    signalsToday,
    strongestLatestSignal: latestStrongSignal
  };
}

module.exports = { getAnalyticsSummary };
