const jwt = require("jsonwebtoken");

function optionalAuth(req, res, next) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return next();

  try {
    req.user = jwt.verify(header.replace("Bearer ", ""), process.env.JWT_SECRET || "dev-secret");
  } catch (error) {
    req.user = null;
  }

  return next();
}

function requireAuth(req, res, next) {
  optionalAuth(req, res, () => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: "Authentication required" });
    }
    return next();
  });
}

module.exports = { optionalAuth, requireAuth };
