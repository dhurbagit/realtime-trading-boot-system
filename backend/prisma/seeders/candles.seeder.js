const INTERVAL_MS = {
  "1m": 60 * 1000,
  "5m": 5 * 60 * 1000,
  "15m": 15 * 60 * 1000,
  "1h": 60 * 60 * 1000
};

// Deterministic base epoch so re-running the seeder never creates duplicate candles
const SEED_BASE_TIME = new Date("2026-06-01T00:00:00.000Z").getTime();

async function seedCandles(prisma, symbolsByName) {
  let createdCount = 0;

  for (const [name, symbol] of Object.entries(symbolsByName)) {
    for (const interval of ["1m", "5m"]) {
      const existingCount = await prisma.candle.count({
        where: { symbolId: symbol.id, interval }
      });

      if (existingCount >= 60) continue;

      const stepMs = INTERVAL_MS[interval];
      let price = symbol.basePrice;
      const rows = [];

      for (let i = 0; i < 60; i += 1) {
        const wave = Math.sin((i + symbol.id) * 0.35) * 0.004 + Math.cos(i * 0.15) * 0.002;
        const open = Number(price.toFixed(6));
        const close = Number((open * (1 + wave)).toFixed(6));
        const high = Number((Math.max(open, close) * 1.0025).toFixed(6));
        const low = Number((Math.min(open, close) * 0.9975).toFixed(6));
        const volume = Number((120 + (i % 15) * 18.5 + symbol.id * 11).toFixed(4));
        const openTime = new Date(SEED_BASE_TIME + i * stepMs);
        const closeTime = new Date(SEED_BASE_TIME + (i + 1) * stepMs - 1);

        rows.push({
          symbolId: symbol.id,
          interval,
          openTime,
          closeTime,
          open,
          high,
          low,
          close,
          volume,
          isClosed: true
        });

        price = close;
      }

      const result = await prisma.candle.createMany({
        data: rows,
        skipDuplicates: true
      });
      createdCount += result.count;
    }
  }

  return { createdCount };
}

module.exports = { seedCandles };
