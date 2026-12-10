const crypto = require("crypto");

function maskEncrypt(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

async function seedExchangeAccounts(prisma, usersByRole) {
  // Paper-safe, inactive placeholder exchange records for testing schema & admin overview
  const specs = [
    { role: "SUPER_ADMIN", exchangeName: "BINANCE_TESTNET" },
    { role: "ADMIN", exchangeName: "BINANCE_PAPER" },
    { role: "PRO_TRADER", exchangeName: "BINANCE_SANDBOX" }
  ];

  let createdCount = 0;

  for (const spec of specs) {
    const user = usersByRole[spec.role];
    if (!user) continue;

    const existing = await prisma.exchangeAccount.findFirst({
      where: { userId: user.id, exchangeName: spec.exchangeName }
    });
    if (existing) continue;

    await prisma.exchangeAccount.create({
      data: {
        userId: user.id,
        exchangeName: spec.exchangeName,
        apiKeyEncrypted: maskEncrypt(`seed-key-${spec.role}-${spec.exchangeName}`),
        apiSecretEncrypted: maskEncrypt(`seed-secret-${spec.role}-${spec.exchangeName}`),
        isActive: false
      }
    });

    createdCount += 1;
  }

  return { createdCount };
}

module.exports = { seedExchangeAccounts };
