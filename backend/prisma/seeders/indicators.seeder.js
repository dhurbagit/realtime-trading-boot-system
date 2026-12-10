const { calculateIndicators } = require("../../src/services/indicator.service");

async function seedIndicators(prisma, symbolsByName) {
  let createdCount = 0;

  for (const symbol of Object.values(symbolsByName)) {
    const latestCandles = await prisma.candle.findMany({
      where: { symbolId: symbol.id, interval: "1m" },
      orderBy: { openTime: "desc" },
      take: 250
    });

    if (!latestCandles.length) continue;

    const latestCandle = latestCandles[0];
    const existingIndicator = await prisma.indicator.findFirst({
      where: { symbolId: symbol.id, candleId: latestCandle.id }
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
    const fallbackClose = chronological[chronological.length - 1].close;

    await prisma.indicator.create({
      data: {
        symbolId: symbol.id,
        interval: "1m",
        candleId: latestCandle.id,
        ema20: computed.ema20 ?? Number((fallbackClose * 0.998).toFixed(6)),
        ema50: computed.ema50 ?? Number((fallbackClose * 0.995).toFixed(6)),
        ema200: computed.ema200 ?? Number((fallbackClose * 0.99).toFixed(6)),
        rsi14: computed.rsi14 ?? 56.42,
        macd: computed.macd ?? Number((fallbackClose * 0.0012).toFixed(6)),
        macdSignal: computed.macdSignal ?? Number((fallbackClose * 0.0009).toFixed(6)),
        macdHistogram: computed.macdHistogram ?? Number((fallbackClose * 0.0003).toFixed(6)),
        atr14: computed.atr14 ?? Number((fallbackClose * 0.0045).toFixed(6)),
        bollingerUpper: computed.bollingerUpper ?? Number((fallbackClose * 1.012).toFixed(6)),
        bollingerMiddle: computed.bollingerMiddle ?? fallbackClose,
        bollingerLower: computed.bollingerLower ?? Number((fallbackClose * 0.988).toFixed(6)),
        volumeAverage: computed.volumeAverage ?? 185.25
      }
    });

    createdCount += 1;
  }

  return { createdCount };
}

module.exports = { seedIndicators };
