const SEED_SYMBOLS = [
  { name: "BTCUSDT", baseAsset: "BTC", quoteAsset: "USDT" },
  { name: "ETHUSDT", baseAsset: "ETH", quoteAsset: "USDT" },
  { name: "BNBUSDT", baseAsset: "BNB", quoteAsset: "USDT" },
  { name: "SOLUSDT", baseAsset: "SOL", quoteAsset: "USDT" },
  { name: "XRPUSDT", baseAsset: "XRP", quoteAsset: "USDT" }
];

async function seedSymbols(prisma) {
  const symbolsByName = {};

  for (const item of SEED_SYMBOLS) {
    const symbol = await prisma.symbol.upsert({
      where: { name: item.name },
      update: {
        baseAsset: item.baseAsset,
        quoteAsset: item.quoteAsset,
        isActive: true
      },
      create: {
        name: item.name,
        baseAsset: item.baseAsset,
        quoteAsset: item.quoteAsset,
        isActive: true
      }
    });

    symbolsByName[item.name] = symbol;
  }

  return symbolsByName;
}

module.exports = { SEED_SYMBOLS, seedSymbols };
