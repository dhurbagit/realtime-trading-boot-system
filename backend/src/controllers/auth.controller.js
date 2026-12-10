const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { prisma } = require("../config/db");
const { getRoleLevel } = require("../config/roles");
const { success, error } = require("../utils/response");

function serializeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    level: typeof user.level === "number" ? user.level : getRoleLevel(user.role)
  };
}

function signToken(user) {
  const payload = serializeUser(user);
  return jwt.sign(payload, process.env.JWT_SECRET || "dev-secret", { expiresIn: "7d" });
}

async function register(req, res) {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password) return error(res, "Name, email, and password are required", 400);

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) return error(res, "Email already registered", 400);

    const user = await prisma.user.create({
      data: {
        name,
        email,
        password: await bcrypt.hash(password, 10),
        role: "TRADER",
        level: getRoleLevel("TRADER")
      }
    });

    await prisma.paperAccount.create({ data: { userId: user.id } });

    return success(res, { token: signToken(user), user: serializeUser(user) }, "Registered");
  } catch (err) {
    return error(res, err.message);
  }
}

async function login(req, res) {
  try {
    const { email, password } = req.body;
    if (!email || !password) return error(res, "Email and password are required", 400);

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return error(res, "Invalid email or password", 401);
    }

    return success(res, { token: signToken(user), user: serializeUser(user) }, "Logged in");
  } catch (err) {
    return error(res, err.message);
  }
}

async function me(req, res) {
  try {
    if (!req.user?.id) return success(res, { user: null });

    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user) return error(res, "User not found", 404);

    return success(res, { user: serializeUser(user) });
  } catch (err) {
    return error(res, err.message);
  }
}

module.exports = { register, login, me };
