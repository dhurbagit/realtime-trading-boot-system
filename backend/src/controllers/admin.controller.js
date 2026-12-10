const { prisma } = require("../config/db");
const { ROLE_DEFINITIONS, getRoleLevel, isValidRole } = require("../config/roles");
const { success, error } = require("../utils/response");

async function getOverview(req, res) {
  try {
    const [
      users,
      symbolsCount,
      candlesCount,
      indicatorsCount,
      signalsCount,
      paperTradesCount,
      openTradesCount,
      paperAccountsCount,
      botSettingsCount,
      aiLogsCount,
      exchangeAccountsCount
    ] = await Promise.all([
      prisma.user.findMany({ select: { role: true, level: true } }),
      prisma.symbol.count(),
      prisma.candle.count(),
      prisma.indicator.count(),
      prisma.signal.count(),
      prisma.paperTrade.count(),
      prisma.paperTrade.count({ where: { status: "OPEN" } }),
      prisma.paperAccount.count(),
      prisma.botSetting.count(),
      prisma.aiAnalysisLog.count(),
      prisma.exchangeAccount.count()
    ]);

    const roleBreakdown = users.reduce((acc, item) => {
      const key = `${item.role} (L${item.level})`;
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {});

    return success(res, {
      counts: {
        users: users.length,
        symbols: symbolsCount,
        candles: candlesCount,
        indicators: indicatorsCount,
        signals: signalsCount,
        paperTrades: paperTradesCount,
        openTrades: openTradesCount,
        paperAccounts: paperAccountsCount,
        botSettings: botSettingsCount,
        aiAnalysisLogs: aiLogsCount,
        exchangeAccounts: exchangeAccountsCount
      },
      roleBreakdown,
      roles: ROLE_DEFINITIONS
    });
  } catch (err) {
    return error(res, err.message);
  }
}

async function listUsers(req, res) {
  try {
    const users = await prisma.user.findMany({
      orderBy: [{ level: "desc" }, { id: "asc" }],
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        level: true,
        createdAt: true,
        paperAccounts: {
          select: {
            id: true,
            balance: true,
            equity: true,
            totalProfit: true,
            totalLoss: true,
            winCount: true,
            lossCount: true
          }
        },
        _count: {
          select: {
            paperTrades: true,
            botSettings: true,
            aiAnalysisLogs: true,
            exchangeAccounts: true
          }
        }
      }
    });

    return success(res, users);
  } catch (err) {
    return error(res, err.message);
  }
}

async function updateUserRole(req, res) {
  try {
    const targetId = Number(req.params.id);
    const nextRole = String(req.body.role || "").toUpperCase();

    if (!isValidRole(nextRole)) {
      return error(res, "Invalid role specified", 400);
    }

    const nextLevel = getRoleLevel(nextRole);
    const actorLevel = typeof req.user.level === "number" ? req.user.level : getRoleLevel(req.user.role);

    const target = await prisma.user.findUnique({ where: { id: targetId } });
    if (!target) return error(res, "User not found", 404);

    if (actorLevel < 5 && (target.level >= 5 || nextLevel >= 5)) {
      return error(res, "Only SUPER_ADMIN (Level 5) can assign or modify SUPER_ADMIN accounts", 403);
    }

    const updated = await prisma.user.update({
      where: { id: targetId },
      data: { role: nextRole, level: nextLevel },
      select: { id: true, name: true, email: true, role: true, level: true }
    });

    return success(res, updated, "User role and level updated");
  } catch (err) {
    return error(res, err.message, 400);
  }
}

async function listAllPaperTrades(req, res) {
  try {
    const trades = await prisma.paperTrade.findMany({
      orderBy: { openedAt: "desc" },
      take: 100,
      include: {
        symbol: true,
        user: { select: { id: true, name: true, email: true, role: true, level: true } }
      }
    });
    return success(res, trades);
  } catch (err) {
    return error(res, err.message);
  }
}

async function listBotSettings(req, res) {
  try {
    const settings = await prisma.botSetting.findMany({
      orderBy: { updatedAt: "desc" },
      include: {
        user: { select: { id: true, name: true, email: true, role: true, level: true } }
      }
    });
    return success(res, settings);
  } catch (err) {
    return error(res, err.message);
  }
}

module.exports = {
  getOverview,
  listUsers,
  updateUserRole,
  listAllPaperTrades,
  listBotSettings
};
