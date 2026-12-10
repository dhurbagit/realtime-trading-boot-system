const ROLE_DEFINITIONS = [
  {
    role: "VIEWER",
    level: 0,
    label: "Level 0 - Viewer",
    description: "Read-only access to live market charts, signals, and analytics",
    startingBalance: 0,
    maxOpenTrades: 0,
    riskPerTrade: 0,
    aiExplanationEnabled: false
  },
  {
    role: "TRADER",
    level: 1,
    label: "Level 1 - Trader",
    description: "Standard paper trading, signals, trade journal, and personal bot settings",
    startingBalance: 10000,
    maxOpenTrades: 3,
    riskPerTrade: 1,
    aiExplanationEnabled: false
  },
  {
    role: "PRO_TRADER",
    level: 2,
    label: "Level 2 - Pro Trader",
    description: "Expanded paper balance, higher open-trade limits, backtesting, and AI signal explanations",
    startingBalance: 50000,
    maxOpenTrades: 10,
    riskPerTrade: 2,
    aiExplanationEnabled: true
  },
  {
    role: "MODERATOR",
    level: 3,
    label: "Level 3 - Moderator",
    description: "Platform monitoring access to Admin overview, users list, signals, and trade oversight",
    startingBalance: 25000,
    maxOpenTrades: 5,
    riskPerTrade: 1.5,
    aiExplanationEnabled: true
  },
  {
    role: "ADMIN",
    level: 4,
    label: "Level 4 - Admin",
    description: "Administrative control over users, role levels (0-4), bot settings, and platform trades",
    startingBalance: 100000,
    maxOpenTrades: 15,
    riskPerTrade: 2,
    aiExplanationEnabled: true
  },
  {
    role: "SUPER_ADMIN",
    level: 5,
    label: "Level 5 - Super Admin",
    description: "Unrestricted system administration across all roles, levels (0-5), and configurations",
    startingBalance: 250000,
    maxOpenTrades: 25,
    riskPerTrade: 2.5,
    aiExplanationEnabled: true
  }
];

const ROLE_LEVELS = {
  VIEWER: 0,
  USER: 1,
  TRADER: 1,
  PRO_TRADER: 2,
  MODERATOR: 3,
  ADMIN: 4,
  SUPER_ADMIN: 5
};

function getRoleLevel(role) {
  const key = String(role || "USER").toUpperCase();
  return Object.prototype.hasOwnProperty.call(ROLE_LEVELS, key) ? ROLE_LEVELS[key] : 1;
}

function isValidRole(role) {
  return Object.prototype.hasOwnProperty.call(ROLE_LEVELS, String(role || "").toUpperCase());
}

module.exports = {
  ROLE_DEFINITIONS,
  ROLE_LEVELS,
  getRoleLevel,
  isValidRole
};
