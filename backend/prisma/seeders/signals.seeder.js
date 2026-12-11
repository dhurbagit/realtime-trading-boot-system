const { calculateIndicators } = require("../../src/services/indicator.service");
const { generateSignal } = require("../../src/services/signal.service");

async function seedSignals(prisma, symbolsByName) {
  const generatedSignals = [];

  for (const symbol of Object.values(symbolsByName)) {
    const candles = await prisma.candle.findMany({
      where: { symbolId: symbol.id, interval: "1m" },
      orderBy: { openTime: "desc" },
      take: 250
    });

    if (candles.length < 50) continue;

    const chronological = candles.reverse().map((c) => ({
      open: Number(c.open),
      high: Number(c.high),
      low: Number(c.low),
      close: Number(c.close),
      volume: Number(c.volume)
    }));

    const latestCandle = chronological[chronological.length - 1];
    const indicators = calculateIndicators(chronological);
    const signal = await generateSignal({
      symbolId: symbol.id,
      interval: "1m",
      candle: latestCandle,
      indicators,
      higherTimeframeIndicators: indicators
    });

    const saved = await prisma.signal.create({
      data: {
        symbolId: symbol.id,
        interval: "1m",
        type: signal.type,
        strength: signal.strength,
        entryPrice: signal.entryPrice,
        stopLoss: signal.stopLoss ?? null,
        takeProfit: signal.takeProfit ?? null,
        riskAmount: signal.riskAmount ?? null,
        rewardAmount: signal.rewardAmount ?? null,
        riskReward: signal.riskReward ?? null,
        suggestedPositionSize: signal.suggestedPositionSize ?? null,
        confidence: signal.confidence ?? 0,
        reason: signal.reason,
        status: "ACTIVE"
      },
      include: { symbol: true }
    });

    generatedSignals.push(saved);
  }

  return generatedSignals;
}

module.exports = { seedSignals };
