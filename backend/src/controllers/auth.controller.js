const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { prisma } = require("../config/db");
const { success, error } = require("../utils/response");

function signToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, name: user.name, role: user.role },
    process.env.JWT_SECRET || "dev-secret",
    { expiresIn: "7d" }
  );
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
        password: await bcrypt.hash(password, 10)
      }
    });

    await prisma.paperAccount.create({ data: { userId: user.id } });

    return success(res, { token: signToken(user), user: { id: user.id, name: user.name, email: user.email } }, "Registered");
  } catch (err) {
    return error(res, err.message);
  }
}

async function login(req, res) {
  try {
    const { email, password } = req.body;
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return error(res, "Invalid email or password", 401);
    }

    return success(res, { token: signToken(user), user: { id: user.id, name: user.name, email: user.email } }, "Logged in");
  } catch (err) {
    return error(res, err.message);
  }
}

async function me(req, res) {
  return success(res, { user: req.user || null });
}

module.exports = { register, login, me };
