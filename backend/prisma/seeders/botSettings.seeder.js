const { ROLE_DEFINITIONS } = require("../../src/config/roles");

async function seedBotSettings(prisma, usersByRole) {
  let upsertedCount = 0;

  // Global fallback setting (userId = null)
  const existingGlobal = await prisma.botSetting.findFirst({
    where: { userId: null, symbol: "BTCUSDT", interval: "1m" }
  });

  if (!existingGlobal) {
    await prisma.botSetting.create({
      data: {
        userId: null,
        symbol: "BTCUSDT",
        interval: "1m",
        isEnabled: true,
        riskPerTrade: 1,
        maxOpenTrades: 3,
        paperTradingOnly: true,
        aiExplanationEnabled: false
      }
    });
    upsertedCount += 1;
  }

  const symbolByRole = {
    SUPER_ADMIN: { symbol: "BTCUSDT", interval: "5m" },
    ADMIN: { symbol: "BTCUSDT", interval: "1m" },
    MODERATOR: { symbol: "ETHUSDT", interval: "5m" },
    PRO_TRADER: { symbol: "SOLUSDT", interval: "15m" },
    TRADER: { symbol: "BTCUSDT", interval: "1m" },
    VIEWER: { symbol: "BTCUSDT", interval: "1m" }
  };

  for (const def of ROLE_DEFINITIONS) {
    const user = usersByRole[def.role];
    if (!user) continue;

    const pair = symbolByRole[def.role] || { symbol: "BTCUSDT", interval: "1m" };

    await prisma.botSetting.upsert({
      where: {
        userId_symbol_interval: {
          userId: user.id,
          symbol: pair.symbol,
          interval: pair.interval
        }
      },
      update: {
        isEnabled: def.level >= 1,
        riskPerTrade: def.riskPerTrade,
        maxOpenTrades: def.maxOpenTrades,
        paperTradingOnly: true,
        aiExplanationEnabled: def.aiExplanationEnabled
      },
      create: {
        userId: user.id,
        symbol: pair.symbol,
        interval: pair.interval,
        isEnabled: def.level >= 1,
        riskPerTrade: def.riskPerTrade,
        maxOpenTrades: def.maxOpenTrades,
        paperTradingOnly: true,
        aiExplanationEnabled: def.aiExplanationEnabled
      }
    });

    upsertedCount += 1;
  }

  return { upsertedCount };
}

module.exports = { seedBotSettings };
