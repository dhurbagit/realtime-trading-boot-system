const { prisma } = require("../config/db");

const defaultSettings = {
  symbol: "BTCUSDT",
  interval: "1m",
  isEnabled: true,
  riskPerTrade: 1,
  maxOpenTrades: 3,
  paperTradingOnly: true,
  aiExplanationEnabled: false
};

async function getSettings(userId = null) {
  const setting = await prisma.botSetting.findFirst({
    where: { userId },
    orderBy: { updatedAt: "desc" }
  });

  return setting || defaultSettings;
}

async function saveSettings(userId, payload) {
  const data = {
    symbol: String(payload.symbol || defaultSettings.symbol).toUpperCase(),
    interval: payload.interval || defaultSettings.interval,
    isEnabled: payload.isEnabled ?? defaultSettings.isEnabled,
    riskPerTrade: Number(payload.riskPerTrade ?? defaultSettings.riskPerTrade),
    maxOpenTrades: Number(payload.maxOpenTrades ?? defaultSettings.maxOpenTrades),
    paperTradingOnly: true,
    aiExplanationEnabled: Boolean(payload.aiExplanationEnabled)
  };

  const existing = await prisma.botSetting.findFirst({
    where: {
      userId: userId || null,
      symbol: data.symbol,
      interval: data.interval
    }
  });

  if (existing) {
    return prisma.botSetting.update({
      where: { id: existing.id },
      data
    });
  }

  return prisma.botSetting.create({
    data: { ...data, userId: userId || null }
  });
}

module.exports = { defaultSettings, getSettings, saveSettings };
