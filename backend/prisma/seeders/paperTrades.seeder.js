const { SEED_USERS } = require("./users.seeder");

// No static/fake trades are seeded — all paper trades are created live by users.
async function seedPaperTrades(prisma, usersByRole) {
  let verifiedAccounts = 0;

  for (const spec of SEED_USERS) {
    const user = usersByRole[spec.role];
    if (!user) continue;

    const account = await prisma.paperAccount.findFirst({ where: { userId: user.id } });
    if (!account) {
      await prisma.paperAccount.create({
        data: {
          userId: user.id,
          balance: spec.startingBalance,
          equity: spec.startingBalance
        }
      });
    }
    verifiedAccounts += 1;
  }

  return { createdCount: 0, verifiedAccounts };
}

module.exports = { seedPaperTrades };
