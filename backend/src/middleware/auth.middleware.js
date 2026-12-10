const jwt = require("jsonwebtoken");
const { getRoleLevel } = require("../config/roles");

function optionalAuth(req, res, next) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return next();

  try {
    const decoded = jwt.verify(header.replace("Bearer ", ""), process.env.JWT_SECRET || "dev-secret");
    req.user = {
      ...decoded,
      role: decoded.role || "USER",
      level: typeof decoded.level === "number" ? decoded.level : getRoleLevel(decoded.role)
    };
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

function requireMinLevel(minLevel) {
  return (req, res, next) => {
    requireAuth(req, res, () => {
      const userLevel = typeof req.user.level === "number" ? req.user.level : getRoleLevel(req.user.role);
      if (userLevel < minLevel) {
        return res.status(403).json({
          success: false,
          message: `Insufficient access level. Requires level ${minLevel} or higher.`
        });
      }
      return next();
    });
  };
}

function requireRole(...allowedRoles) {
  const normalized = allowedRoles.map((role) => String(role).toUpperCase());
  return (req, res, next) => {
    requireAuth(req, res, () => {
      const userRole = String(req.user.role || "USER").toUpperCase();
      if (!normalized.includes(userRole)) {
        return res.status(403).json({
          success: false,
          message: `Access denied. Allowed roles: ${normalized.join(", ")}`
        });
      }
      return next();
    });
  };
}

function rejectViewerWrite(req, res, next) {
  if (req.user && req.user.level < 1) {
    return res.status(403).json({
      success: false,
      message: "Viewer level (0) has read-only access and cannot modify trades or settings."
    });
  }
  return next();
}

module.exports = {
  optionalAuth,
  requireAuth,
  requireMinLevel,
  requireRole,
  rejectViewerWrite
};
