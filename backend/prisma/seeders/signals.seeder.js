const SEED_SIGNALS = [
  {
    symbol: "BTCUSDT",
    interval: "1m",
    type: "BUY",
    strength: "STRONG",
    entryPrice: 88620,
    stopLoss: 88180,
    takeProfit: 89500,
    riskAmount: 440,
    rewardAmount: 880,
    riskReward: 2,
    suggestedPositionSize: 0.22727273,
    confidence: 90,
    status: "ACTIVE",
    reason: "[SEED] Higher timeframe trend matches, EMA alignment confirms trend, MACD histogram bullish, volume above average"
  },
  {
    symbol: "ETHUSDT",
    interval: "5m",
    type: "BUY",
    strength: "STRONG",
    entryPrice: 3165,
    stopLoss: 3120,
    takeProfit: 3255,
    riskAmount: 45,
    rewardAmount: 90,
    riskReward: 2,
    suggestedPositionSize: 2.22222222,
    confidence: 88,
    status: "WON",
    reason: "[SEED] Bullish EMA20/50/200 stack with RSI 58 and strong breakout volume"
  },
  {
    symbol: "SOLUSDT",
    interval: "15m",
    type: "SELL",
    strength: "MEDIUM",
    entryPrice: 179.4,
    stopLoss: 182.4,
    takeProfit: 173.4,
    riskAmount: 3,
    rewardAmount: 6,
    riskReward: 2,
    suggestedPositionSize: 33.33333333,
    confidence: 78,
    status: "ACTIVE",
    reason: "[SEED] Price rejected below EMA20 with negative MACD histogram and bearish RSI momentum"
  },
  {
    symbol: "BNBUSDT",
    interval: "1h",
    type: "SELL",
    strength: "MEDIUM",
    entryPrice: 648.5,
    stopLoss: 656.5,
    takeProfit: 632.5,
    riskAmount: 8,
    rewardAmount: 16,
    riskReward: 2,
    suggestedPositionSize: 12.5,
    confidence: 74,
    status: "LOST",
    reason: "[SEED] Short-term pullback setup below mid Bollinger Band with moderate volume"
  },
  {
    symbol: "XRPUSDT",
    interval: "1m",
    type: "HOLD",
    strength: "WEAK",
    entryPrice: 2.35,
    stopLoss: null,
    takeProfit: null,
    riskAmount: null,
    rewardAmount: null,
    riskReward: null,
    suggestedPositionSize: null,
    confidence: 45,
    status: "ACTIVE",
    reason: "[SEED] Sideways consolidation near EMA50; waiting for volume confirmation"
  }
];

async function seedSignals(prisma, symbolsByName) {
  const seededSignals = [];

  for (const item of SEED_SIGNALS) {
    const symbol = symbolsByName[item.symbol];
    if (!symbol) continue;

    let signal = await prisma.signal.findFirst({
      where: {
        symbolId: symbol.id,
        interval: item.interval,
        reason: item.reason
      },
      include: { symbol: true }
    });

    if (!signal) {
      signal = await prisma.signal.create({
        data: {
          symbolId: symbol.id,
          interval: item.interval,
          type: item.type,
          strength: item.strength,
          entryPrice: item.entryPrice,
          stopLoss: item.stopLoss,
          takeProfit: item.takeProfit,
          riskAmount: item.riskAmount,
          rewardAmount: item.rewardAmount,
          riskReward: item.riskReward,
          suggestedPositionSize: item.suggestedPositionSize,
          confidence: item.confidence,
          reason: item.reason,
          status: item.status
        },
        include: { symbol: true }
      });
    }

    seededSignals.push(signal);
  }

  return seededSignals;
}

module.exports = { seedSignals };
