const { fetchHistoricalCandles } = require("../../src/services/binance.service");

async function seedCandles(prisma, symbolsByName) {
  let syncedCount = 0;

  for (const name of Object.keys(symbolsByName)) {
    for (const interval of ["1m", "5m", "15m", "1h"]) {
      try {
        const candles = await fetchHistoricalCandles({
          symbol: name,
          interval,
          limit: 250,
          store: true,
          region: "GLOBAL"
        });
        syncedCount += candles.length;
      } catch (err) {
        console.warn(`Live candle fetch skipped for ${name}:${interval}: ${err.message}`);
      }
    }
  }

  return { syncedCount };
}

module.exports = { seedCandles };
