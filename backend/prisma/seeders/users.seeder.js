const bcrypt = require("bcryptjs");
const { ROLE_LEVELS } = require("../../src/config/roles");

const SEED_USERS = [
  {
    name: "Super Admin",
    email: "superadmin@tradingbot.com",
    password: "SuperAdmin@123",
    role: "SUPER_ADMIN",
    level: ROLE_LEVELS.SUPER_ADMIN,
    startingBalance: 250000
  },
  {
    name: "Admin User",
    email: "admin@tradingbot.com",
    password: "Admin@123",
    role: "ADMIN",
    level: ROLE_LEVELS.ADMIN,
    startingBalance: 100000
  },
  {
    name: "Moderator User",
    email: "moderator@tradingbot.com",
    password: "Moderator@123",
    role: "MODERATOR",
    level: ROLE_LEVELS.MODERATOR,
    startingBalance: 25000
  },
  {
    name: "Pro Trader",
    email: "pro@tradingbot.com",
    password: "ProTrader@123",
    role: "PRO_TRADER",
    level: ROLE_LEVELS.PRO_TRADER,
    startingBalance: 50000
  },
  {
    name: "Standard Trader",
    email: "trader@tradingbot.com",
    password: "Trader@123",
    role: "TRADER",
    level: ROLE_LEVELS.TRADER,
    startingBalance: 10000
  },
  {
    name: "Market Viewer",
    email: "viewer@tradingbot.com",
    password: "Viewer@123",
    role: "VIEWER",
    level: ROLE_LEVELS.VIEWER,
    startingBalance: 0
  }
];

async function seedUsers(prisma) {
  const usersByRole = {};

  for (const spec of SEED_USERS) {
    const passwordHash = await bcrypt.hash(spec.password, 10);

    const user = await prisma.user.upsert({
      where: { email: spec.email },
      update: {
        name: spec.name,
        password: passwordHash,
        role: spec.role,
        level: spec.level
      },
      create: {
        name: spec.name,
        email: spec.email,
        password: passwordHash,
        role: spec.role,
        level: spec.level
      }
    });

    const existingAccount = await prisma.paperAccount.findFirst({
      where: { userId: user.id }
    });

    if (!existingAccount) {
      await prisma.paperAccount.create({
        data: {
          userId: user.id,
          balance: spec.startingBalance,
          equity: spec.startingBalance
        }
      });
    }

    usersByRole[spec.role] = user;
  }

  // Ensure any pre-existing USER rows have level = 1
  await prisma.user.updateMany({
    where: { role: "USER", level: { not: 1 } },
    data: { level: 1 }
  });

  return { usersByRole, credentials: SEED_USERS };
}

module.exports = { SEED_USERS, seedUsers };
