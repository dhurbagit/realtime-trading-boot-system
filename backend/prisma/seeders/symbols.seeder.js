const SEED_SYMBOLS = [
  { name: "BTCUSDT", baseAsset: "BTC", quoteAsset: "USDT", basePrice: 88500 },
  { name: "ETHUSDT", baseAsset: "ETH", quoteAsset: "USDT", basePrice: 3150 },
  { name: "BNBUSDT", baseAsset: "BNB", quoteAsset: "USDT", basePrice: 645 },
  { name: "SOLUSDT", baseAsset: "SOL", quoteAsset: "USDT", basePrice: 178 },
  { name: "XRPUSDT", baseAsset: "XRP", quoteAsset: "USDT", basePrice: 2.35 }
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

    symbolsByName[item.name] = { ...symbol, basePrice: item.basePrice };
  }

  return symbolsByName;
}

module.exports = { SEED_SYMBOLS, seedSymbols };
