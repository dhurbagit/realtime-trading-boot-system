const { supportedSymbols, subscribeStream, fetchHistoricalCandles } = require("../services/binance.service");
const { syncLiveMarketSnapshots } = require("../services/tradingview.service");
const { logger } = require("../utils/logger");

let syncStarted = false;

function startLiveMarketSyncJob(io) {
  if (syncStarted) return;
  syncStarted = true;

  logger.info("Starting continuous LIVE database market sync for all pairs...");

  // 1. Subscribe live 1m WebSocket streams for ALL tracked pairs so DB continuously updates
  supportedSymbols.forEach((symbol, index) => {
    setTimeout(() => {
      subscribeStream(io, symbol, "1m", "GLOBAL").catch((err) => {
        logger.error(`Live stream start failed for ${symbol}: ${err.message}`);
      });
    }, index * 600);
  });

  // 2. Capture live 24h screener snapshots into PostgreSQL immediately and every 60 seconds
  setTimeout(() => {
    syncLiveMarketSnapshots(io).catch((err) => logger.error(`Initial screener sync failed: ${err.message}`));
  }, 2500);

  setInterval(() => {
    syncLiveMarketSnapshots(io).catch((err) => logger.error(`Periodic screener sync failed: ${err.message}`));
  }, 60 * 1000);

  // 3. Keep higher timeframes (5m, 15m, 1h) fresh in PostgreSQL every 5 minutes for market study
  setInterval(async () => {
    for (const symbol of supportedSymbols) {
      for (const interval of ["5m", "15m", "1h"]) {
        try {
          await fetchHistoricalCandles({ symbol, interval, limit: 30, store: true, region: "GLOBAL" });
        } catch (err) {
          logger.error(`Multi-TF sync failed for ${symbol}:${interval}: ${err.message}`);
        }
      }
    }
  }, 5 * 60 * 1000);
}

module.exports = { startLiveMarketSyncJob };
