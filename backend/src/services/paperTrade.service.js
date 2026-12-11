const { prisma } = require("../config/db");

async function getOrCreatePaperAccount(userId = null) {
  const existing = await prisma.paperAccount.findFirst({ where: { userId } });
  if (existing) return existing;
  return prisma.paperAccount.create({ data: { userId } });
}

async function openPaperTrade({
  signalId = null,
  symbol = null,
  type = null,
  quantity,
  entryPrice = null,
  stopLoss = null,
  takeProfit = null,
  reason = null,
  userId = null
}) {
  const account = await getOrCreatePaperAccount(userId);

  if (signalId) {
    const signal = await prisma.signal.findUnique({
      where: { id: Number(signalId) },
      include: { symbol: true }
    });

    if (!signal) throw new Error("Signal not found");
    if (signal.type === "HOLD") throw new Error("Cannot open a paper trade from a HOLD signal");

    const riskAmount = Number(signal.riskAmount || 0);
    const riskPerTrade = Number(signal.suggestedPositionSize || 0);
    const finalQuantity = Number(quantity || riskPerTrade || (riskAmount > 0 ? 100 / riskAmount : 0.01));

    return prisma.paperTrade.create({
      data: {
        signalId: signal.id,
        symbolId: signal.symbolId,
        userId,
        accountId: account.id,
        type: signal.type,
        entryPrice: signal.entryPrice,
        quantity: finalQuantity,
        stopLoss: signal.stopLoss,
        takeProfit: signal.takeProfit,
        status: "OPEN",
        reason: reason || signal.reason
      },
      include: { signal: true, symbol: true, account: true }
    });
  }

  // Direct dynamic BUY / SELL practice trade (from AI recommendation or Dashboard Buy/Sell buttons)
  const tradeType = String(type || "").toUpperCase();
  if (!["BUY", "SELL"].includes(tradeType)) {
    throw new Error("Trade side must be BUY or SELL");
  }

  const symbolName = String(symbol || "BTCUSDT").toUpperCase();
  const dbSymbol = await prisma.symbol.findUnique({ where: { name: symbolName } });
  if (!dbSymbol) throw new Error(`Unknown market symbol: ${symbolName}`);

  let resolvedEntry = Number(entryPrice);
  if (!Number.isFinite(resolvedEntry) || resolvedEntry <= 0) {
    const latestCandle = await prisma.candle.findFirst({
      where: { symbolId: dbSymbol.id },
      orderBy: { openTime: "desc" }
    });
    resolvedEntry = latestCandle ? Number(latestCandle.close) : 0;
  }

  if (!Number.isFinite(resolvedEntry) || resolvedEntry <= 0) {
    throw new Error(`Live price unavailable for ${symbolName}`);
  }

  const resolvedStopLoss =
    Number.isFinite(Number(stopLoss)) && Number(stopLoss) > 0
      ? Number(stopLoss)
      : Number((tradeType === "BUY" ? resolvedEntry * 0.99 : resolvedEntry * 1.01).toFixed(6));

  const resolvedTakeProfit =
    Number.isFinite(Number(takeProfit)) && Number(takeProfit) > 0
      ? Number(takeProfit)
      : Number((tradeType === "BUY" ? resolvedEntry * 1.02 : resolvedEntry * 0.98).toFixed(6));

  const finalQuantity = Number(quantity) > 0 ? Number(quantity) : 0.01;

  return prisma.paperTrade.create({
    data: {
      signalId: null,
      symbolId: dbSymbol.id,
      userId,
      accountId: account.id,
      type: tradeType,
      entryPrice: resolvedEntry,
      quantity: finalQuantity,
      stopLoss: resolvedStopLoss,
      takeProfit: resolvedTakeProfit,
      status: "OPEN",
      reason: reason || `Quick ${tradeType} practice trade on ${symbolName}`
    },
    include: { signal: true, symbol: true, account: true }
  });
}

async function closePaperTrade({ tradeId, exitPrice, result = null, reason = "Manual close" }) {
  const trade = await prisma.paperTrade.findUnique({
    where: { id: Number(tradeId) },
    include: { account: true }
  });

  if (!trade) throw new Error("Paper trade not found");
  if (trade.status === "CLOSED") throw new Error("Paper trade is already closed");

  const entry = Number(trade.entryPrice);
  const exit = Number(exitPrice);
  const quantity = Number(trade.quantity);
  const profitLoss = trade.type === "BUY" ? (exit - entry) * quantity : (entry - exit) * quantity;
  const finalResult = result || (profitLoss >= 0 ? "WON" : "LOST");

  const updatedTrade = await prisma.paperTrade.update({
    where: { id: trade.id },
    data: {
      exitPrice: exit,
      profitLoss,
      status: "CLOSED",
      result: finalResult,
      reason,
      closedAt: new Date()
    },
    include: { signal: true, symbol: true, account: true }
  });

  if (trade.accountId) {
    await prisma.paperAccount.update({
      where: { id: trade.accountId },
      data: {
        balance: Number(trade.account.balance) + profitLoss,
        equity: Number(trade.account.equity) + profitLoss,
        totalProfit: profitLoss >= 0 ? Number(trade.account.totalProfit) + profitLoss : trade.account.totalProfit,
        totalLoss: profitLoss < 0 ? Number(trade.account.totalLoss) + Math.abs(profitLoss) : trade.account.totalLoss,
        winCount: profitLoss >= 0 ? trade.account.winCount + 1 : trade.account.winCount,
        lossCount: profitLoss < 0 ? trade.account.lossCount + 1 : trade.account.lossCount
      }
    });
  }

  return updatedTrade;
}

async function listPaperTrades(userId = null) {
  return prisma.paperTrade.findMany({
    where: userId ? { userId } : {},
    orderBy: { openedAt: "desc" },
    take: 50,
    include: { signal: true, symbol: true, account: true }
  });
}

async function getTradeJournal(userId = null) {
  return prisma.paperTrade.findMany({
    where: userId ? { userId } : {},
    orderBy: { openedAt: "desc" },
    include: { signal: true, symbol: true, account: true }
  });
}

async function autoCloseOpenTradesForCandle(io, candle) {
  const symbol = await prisma.symbol.findUnique({ where: { name: candle.symbol } });
  if (!symbol) return [];

  const openTrades = await prisma.paperTrade.findMany({
    where: { symbolId: symbol.id, status: "OPEN" },
    include: { account: true, symbol: true, signal: true }
  });

  const closed = [];
  for (const trade of openTrades) {
    const low = Number(candle.low);
    const high = Number(candle.high);
    const stopLoss = Number(trade.stopLoss);
    const takeProfit = Number(trade.takeProfit);

    if (trade.type === "BUY" && low <= stopLoss) {
      closed.push(await closePaperTrade({ tradeId: trade.id, exitPrice: stopLoss, result: "LOST", reason: "Stop loss hit" }));
    } else if (trade.type === "BUY" && high >= takeProfit) {
      closed.push(await closePaperTrade({ tradeId: trade.id, exitPrice: takeProfit, result: "WON", reason: "Take profit hit" }));
    } else if (trade.type === "SELL" && high >= stopLoss) {
      closed.push(await closePaperTrade({ tradeId: trade.id, exitPrice: stopLoss, result: "LOST", reason: "Stop loss hit" }));
    } else if (trade.type === "SELL" && low <= takeProfit) {
      closed.push(await closePaperTrade({ tradeId: trade.id, exitPrice: takeProfit, result: "WON", reason: "Take profit hit" }));
    }
  }

  closed.forEach((trade) => {
    io.emit("paperTrade:update", trade);
    io.emit("alert:new", {
      type: trade.result === "WON" ? "SUCCESS" : "DANGER",
      message: `Paper trade #${trade.id} ${trade.result}: ${trade.reason}`
    });
  });

  return closed;
}

module.exports = {
  getOrCreatePaperAccount,
  openPaperTrade,
  closePaperTrade,
  listPaperTrades,
  getTradeJournal,
  autoCloseOpenTradesForCandle
};
