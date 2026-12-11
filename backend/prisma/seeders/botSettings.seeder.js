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
    SUPER_ADMIN: { symbol: "BTCUSDT", interval: "5m", region: "GLOBAL" },
    ADMIN: { symbol: "BTCUSDT", interval: "1m", region: "NP" },
    MODERATOR: { symbol: "ETHUSDT", interval: "5m", region: "EU" },
    PRO_TRADER: { symbol: "SOLUSDT", interval: "15m", region: "US" },
    TRADER: { symbol: "BTCUSDT", interval: "1m", region: "SG" },
    VIEWER: { symbol: "BTCUSDT", interval: "1m", region: "UK" }
  };

  for (const def of ROLE_DEFINITIONS) {
    const user = usersByRole[def.role];
    if (!user) continue;

    const pair = symbolByRole[def.role] || { symbol: "BTCUSDT", interval: "1m", region: "GLOBAL" };

    await prisma.botSetting.upsert({
      where: {
        userId_symbol_interval: {
          userId: user.id,
          symbol: pair.symbol,
          interval: pair.interval
        }
      },
      update: {
        region: pair.region,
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
        region: pair.region,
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
