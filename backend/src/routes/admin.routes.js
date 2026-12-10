const router = require("express").Router();
const {
  getOverview,
  listUsers,
  updateUserRole,
  listAllPaperTrades,
  listBotSettings
} = require("../controllers/admin.controller");
const { requireMinLevel } = require("../middleware/auth.middleware");

router.get("/overview", requireMinLevel(3), getOverview);
router.get("/users", requireMinLevel(3), listUsers);
router.patch("/users/:id/role", requireMinLevel(4), updateUserRole);
router.get("/paper-trades", requireMinLevel(3), listAllPaperTrades);
router.get("/bot-settings", requireMinLevel(3), listBotSettings);

module.exports = router;
