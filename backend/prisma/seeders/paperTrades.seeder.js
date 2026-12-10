const { SEED_USERS } = require("./users.seeder");

async function seedPaperTrades(prisma, usersByRole, symbolsByName, seededSignals) {
  const signalBySymbol = {};
  for (const sig of seededSignals) {
    if (sig.symbol?.name) signalBySymbol[sig.symbol.name] = sig;
  }

  const tradeSpecs = [
    {
      role: "SUPER_ADMIN",
      symbol: "BTCUSDT",
      type: "BUY",
      entryPrice: 88620,
      exitPrice: 89500,
      quantity: 0.25,
      stopLoss: 88180,
      takeProfit: 89500,
      status: "CLOSED",
      result: "WON",
      reason: "[SEED] Super Admin BTCUSDT take profit hit"
    },
    {
      role: "ADMIN",
      symbol: "ETHUSDT",
      type: "BUY",
      entryPrice: 3165,
      exitPrice: 3255,
      quantity: 2.0,
      stopLoss: 3120,
      takeProfit: 3255,
      status: "CLOSED",
      result: "WON",
      reason: "[SEED] Admin ETHUSDT breakout trade closed at target"
    },
    {
      role: "ADMIN",
      symbol: "BTCUSDT",
      type: "BUY",
      entryPrice: 88620,
      exitPrice: null,
      quantity: 0.15,
      stopLoss: 88180,
      takeProfit: 89500,
      status: "OPEN",
      result: null,
      reason: "[SEED] Admin active BTCUSDT paper position"
    },
    {
      role: "MODERATOR",
      symbol: "SOLUSDT",
      type: "SELL",
      entryPrice: 179.4,
      exitPrice: 173.4,
      quantity: 15,
      stopLoss: 182.4,
      takeProfit: 173.4,
      status: "CLOSED",
      result: "WON",
      reason: "[SEED] Moderator SOLUSDT short closed in profit"
    },
    {
      role: "PRO_TRADER",
      symbol: "BNBUSDT",
      type: "SELL",
      entryPrice: 648.5,
      exitPrice: 656.5,
      quantity: 8,
      stopLoss: 656.5,
      takeProfit: 632.5,
      status: "CLOSED",
      result: "LOST",
      reason: "[SEED] Pro Trader BNBUSDT stop loss hit"
    },
    {
      role: "PRO_TRADER",
      symbol: "SOLUSDT",
      type: "SELL",
      entryPrice: 179.4,
      exitPrice: null,
      quantity: 25,
      stopLoss: 182.4,
      takeProfit: 173.4,
      status: "OPEN",
      result: null,
      reason: "[SEED] Pro Trader active SOLUSDT momentum short"
    },
    {
      role: "TRADER",
      symbol: "ETHUSDT",
      type: "BUY",
      entryPrice: 3165,
      exitPrice: 3225,
      quantity: 1.0,
      stopLoss: 3120,
      takeProfit: 3255,
      status: "CLOSED",
      result: "WON",
      reason: "[SEED] Standard Trader ETHUSDT manual close in profit"
    }
  ];

  let createdCount = 0;

  for (const spec of tradeSpecs) {
    const user = usersByRole[spec.role];
    const symbol = symbolsByName[spec.symbol];
    if (!user || !symbol) continue;

    const existing = await prisma.paperTrade.findFirst({
      where: { userId: user.id, reason: spec.reason }
    });
    if (existing) continue;

    const account = await prisma.paperAccount.findFirst({
      where: { userId: user.id }
    });

    const signal = signalBySymbol[spec.symbol] || null;
    const profitLoss =
      spec.status === "CLOSED" && spec.exitPrice !== null
        ? spec.type === "BUY"
          ? (spec.exitPrice - spec.entryPrice) * spec.quantity
          : (spec.entryPrice - spec.exitPrice) * spec.quantity
        : null;

    await prisma.paperTrade.create({
      data: {
        signalId: signal ? signal.id : null,
        symbolId: symbol.id,
        userId: user.id,
        accountId: account ? account.id : null,
        type: spec.type,
        entryPrice: spec.entryPrice,
        exitPrice: spec.exitPrice,
        quantity: spec.quantity,
        stopLoss: spec.stopLoss,
        takeProfit: spec.takeProfit,
        profitLoss,
        status: spec.status,
        result: spec.result,
        reason: spec.reason,
        closedAt: spec.status === "CLOSED" ? new Date() : null
      }
    });

    createdCount += 1;
  }

  // Recalculate seeded users' paper account stats from their closed trades
  for (const spec of SEED_USERS) {
    const user = usersByRole[spec.role];
    if (!user) continue;

    const account = await prisma.paperAccount.findFirst({ where: { userId: user.id } });
    if (!account) continue;

    const closedTrades = await prisma.paperTrade.findMany({
      where: { userId: user.id, status: "CLOSED" }
    });

    let totalProfit = 0;
    let totalLoss = 0;
    let winCount = 0;
    let lossCount = 0;

    for (const trade of closedTrades) {
      const pnl = Number(trade.profitLoss || 0);
      if (pnl >= 0) {
        totalProfit += pnl;
        winCount += 1;
      } else {
        totalLoss += Math.abs(pnl);
        lossCount += 1;
      }
    }

    const netBalance = spec.startingBalance + totalProfit - totalLoss;

    await prisma.paperAccount.update({
      where: { id: account.id },
      data: {
        balance: netBalance,
        equity: netBalance,
        totalProfit,
        totalLoss,
        winCount,
        lossCount
      }
    });
  }

  return { createdCount };
}

module.exports = { seedPaperTrades };
