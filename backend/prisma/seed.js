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
  console.log("Running all database seeders...\n");

  const { usersByRole, credentials } = await seedUsers(prisma);
  console.log(`1. Users & PaperAccounts seeded (${Object.keys(usersByRole).length} role levels)`);

  const symbolsByName = await seedSymbols(prisma);
  console.log(`2. Symbols seeded (${Object.keys(symbolsByName).length} active pairs)`);

  const candlesResult = await seedCandles(prisma, symbolsByName);
  console.log(`3. Candles seeded (${candlesResult.createdCount} new rows)`);

  const indicatorsResult = await seedIndicators(prisma, symbolsByName);
  console.log(`4. Indicators seeded (${indicatorsResult.createdCount} new rows)`);

  const seededSignals = await seedSignals(prisma, symbolsByName);
  console.log(`5. Signals seeded (${seededSignals.length} verified signals)`);

  const tradesResult = await seedPaperTrades(prisma, usersByRole, symbolsByName, seededSignals);
  console.log(`6. PaperTrades seeded (${tradesResult.createdCount} new rows)`);

  const settingsResult = await seedBotSettings(prisma, usersByRole);
  console.log(`7. BotSettings seeded (${settingsResult.upsertedCount} profiles)`);

  const aiLogsResult = await seedAiAnalysisLogs(prisma, usersByRole, seededSignals);
  console.log(`8. AiAnalysisLogs seeded (${aiLogsResult.createdCount} new rows)`);

  const exchangeResult = await seedExchangeAccounts(prisma, usersByRole);
  console.log(`9. ExchangeAccounts seeded (${exchangeResult.createdCount} new rows)`);

  console.log("\nSeeded Login Credentials (All Levels):");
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
