const { prisma } = require("../config/db");
const { getRegion } = require("../config/regions");

const defaultSettings = {
  symbol: "BTCUSDT",
  interval: "1m",
  region: "GLOBAL",
  isEnabled: true,
  riskPerTrade: 1,
  maxOpenTrades: 3,
  paperTradingOnly: true,
  aiExplanationEnabled: true
};

async function getSettings(userId = null) {
  const setting = await prisma.botSetting.findFirst({
    where: { userId },
    orderBy: { updatedAt: "desc" }
  });

  if (!setting) return defaultSettings;
  return {
    ...setting,
    region: getRegion(setting.region).code
  };
}

async function saveSettings(userId, payload) {
  const current = await getSettings(userId);
  const regionCode = getRegion(payload.region || current.region || defaultSettings.region).code;

  const data = {
    symbol: String(payload.symbol || current.symbol || defaultSettings.symbol).toUpperCase(),
    interval: payload.interval || current.interval || defaultSettings.interval,
    region: regionCode,
    isEnabled: payload.isEnabled ?? current.isEnabled ?? defaultSettings.isEnabled,
    riskPerTrade: Number(payload.riskPerTrade ?? current.riskPerTrade ?? defaultSettings.riskPerTrade),
    maxOpenTrades: Number(payload.maxOpenTrades ?? current.maxOpenTrades ?? defaultSettings.maxOpenTrades),
    paperTradingOnly: true,
    aiExplanationEnabled: Boolean(payload.aiExplanationEnabled ?? current.aiExplanationEnabled)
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
