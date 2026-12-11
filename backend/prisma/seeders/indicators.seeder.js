const { calculateIndicators } = require("../../src/services/indicator.service");

async function seedIndicators(prisma, symbolsByName) {
  let createdCount = 0;

  for (const symbol of Object.values(symbolsByName)) {
    for (const interval of ["1m", "5m"]) {
      const latestCandles = await prisma.candle.findMany({
        where: { symbolId: symbol.id, interval },
        orderBy: { openTime: "desc" },
        take: 250
      });

      if (latestCandles.length < 20) continue;

      const latestCandle = latestCandles[0];
      const existingIndicator = await prisma.indicator.findFirst({
        where: { symbolId: symbol.id, interval, candleId: latestCandle.id }
      });

      if (existingIndicator) continue;

      const chronological = latestCandles.reverse().map((c) => ({
        open: Number(c.open),
        high: Number(c.high),
        low: Number(c.low),
        close: Number(c.close),
        volume: Number(c.volume)
      }));

      const computed = calculateIndicators(chronological);

      await prisma.indicator.create({
        data: {
          symbolId: symbol.id,
          interval,
          candleId: latestCandle.id,
          ema20: computed.ema20,
          ema50: computed.ema50,
          ema200: computed.ema200,
          rsi14: computed.rsi14,
          macd: computed.macd,
          macdSignal: computed.macdSignal,
          macdHistogram: computed.macdHistogram,
          atr14: computed.atr14,
          bollingerUpper: computed.bollingerUpper,
          bollingerMiddle: computed.bollingerMiddle,
          bollingerLower: computed.bollingerLower,
          volumeAverage: computed.volumeAverage
        }
      });

      createdCount += 1;
    }
  }

  return { createdCount };
}

module.exports = { seedIndicators };
