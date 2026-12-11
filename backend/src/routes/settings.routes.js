const router = require("express").Router();
const {
  readSettings,
  updateSettings,
  readBotRules,
  updateBotRules,
  triggerTestAlert
} = require("../controllers/settings.controller");
const { optionalAuth, rejectViewerWrite } = require("../middleware/auth.middleware");

router.get("/", optionalAuth, readSettings);
router.put("/", optionalAuth, rejectViewerWrite, updateSettings);
router.get("/bot-rules", optionalAuth, readBotRules);
router.put("/bot-rules", optionalAuth, rejectViewerWrite, updateBotRules);
router.post("/test-alert", optionalAuth, triggerTestAlert);

module.exports = router;
