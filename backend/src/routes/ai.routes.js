const router = require("express").Router();
const {
  status,
  chat,
  marketBrief,
  tradeCoach,
  backtestReview,
  generatePine,
  critiqueIdea,
  updateKey,
  getLogs
} = require("../controllers/ai.controller");
const { optionalAuth, requireMinLevel } = require("../middleware/auth.middleware");

router.get("/status", optionalAuth, status);
router.post("/chat", optionalAuth, chat);
router.post("/market-brief", optionalAuth, marketBrief);
router.post("/trade-coach", optionalAuth, tradeCoach);
router.post("/backtest-review", optionalAuth, backtestReview);
router.post("/pine-script", optionalAuth, generatePine);
router.post("/ideas/:id/critique", optionalAuth, critiqueIdea);
router.post("/key", requireMinLevel(4), updateKey);
router.get("/logs", optionalAuth, getLogs);

module.exports = router;
