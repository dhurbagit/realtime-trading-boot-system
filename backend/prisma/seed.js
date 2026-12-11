require("dotenv").config();

const { PrismaClient } = require("@prisma/client");
const { seedUsers } = require("./seeders/users.seeder");
const { seedSymbols } = require("./seeders/symbols.seeder");
const { seedCandles } = require("./seeders/candles.seeder");
const { seedIndicators } = require("./seeders/indicators.seeder");
const { seedSignals } = require("./seeders/signals.seeder");
const { seedPaperTrades } = require("./seeders/paperTrades.seeder");
const { seedBotSettings } = require("./seeders/botSettings.seeder");
const { seedAiAnalysisLogs } = require("./seeders/aiAnalysisLogs.seeder");
const { seedExchangeAccounts } = require("./seeders/exchangeAccounts.seeder");

const prisma = new PrismaClient();

async function main() {
  console.log("Running LIVE database seeders (zero static market data)...\n");

  const { usersByRole, credentials } = await seedUsers(prisma);
  console.log(`1. Users & PaperAccounts ready (${Object.keys(usersByRole).length} role levels)`);

  const symbolsByName = await seedSymbols(prisma);
  console.log(`2. Symbols ready (${Object.keys(symbolsByName).length} live pairs)`);

  const settingsResult = await seedBotSettings(prisma, usersByRole);
  console.log(`3. BotSettings ready (${settingsResult.upsertedCount} regional profiles)`);

  const candlesResult = await seedCandles(prisma, symbolsByName);
  console.log(`4. Live Binance Candles synced (${candlesResult.syncedCount} real candles)`);

  const indicatorsResult = await seedIndicators(prisma, symbolsByName);
  console.log(`5. Live Indicators computed (${indicatorsResult.createdCount} real rows)`);

  const liveSignals = await seedSignals(prisma, symbolsByName);
  console.log(`6. Live Signals evaluated (${liveSignals.length} real signals)`);

  const tradesResult = await seedPaperTrades(prisma, usersByRole);
  console.log(`7. PaperAccounts verified (${tradesResult.verifiedAccounts} accounts, 0 fake trades)`);

  await seedAiAnalysisLogs();
  await seedExchangeAccounts();
  console.log("8. Static AI logs & fake broker rows disabled (100% live runtime only)");

  console.log("\nLogin Credentials (All Levels):");
  console.table(
    credentials.map((item) => ({
      level: item.level,
      role: item.role,
      email: item.email,
      password: item.password,
      startingBalance: item.startingBalance
    }))
  );
}

main()
  .catch((err) => {
    console.error("Seeder failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
