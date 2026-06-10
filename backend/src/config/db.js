const { PrismaClient } = require("@prisma/client");
const { logger } = require("../utils/logger");

const prisma = new PrismaClient({
  log: ["error", "warn"]
});

async function connectDatabase() {
  try {
    await prisma.$connect();
    logger.info("PostgreSQL connected with Prisma");
  } catch (error) {
    logger.error(`Database connection failed: ${error.message}`);
  }
}

module.exports = {
  prisma,
  connectDatabase
};
