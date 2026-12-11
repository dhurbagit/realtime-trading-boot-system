const router = require("express").Router();
const ctrl = require("../controllers/tradingview.controller");
const { optionalAuth, requireAuth, rejectViewerWrite } = require("../middleware/auth.middleware");

// Live Crypto Screener & Historical Market Snapshots
router.get("/screener", optionalAuth, ctrl.screener);
router.post("/screener/refresh", optionalAuth, ctrl.refreshScreener);
router.get("/screener/history", optionalAuth, ctrl.screenerHistory);

// Server-Side Price & Indicator Alerts
router.get("/alerts", optionalAuth, ctrl.getAlerts);
router.post("/alerts", optionalAuth, rejectViewerWrite, ctrl.postAlert);
router.delete("/alerts/:id", optionalAuth, rejectViewerWrite, ctrl.removeAlert);

// Interactive Chart Drawing Tools (persisted in DB)
router.get("/drawings", optionalAuth, ctrl.getDrawings);
router.post("/drawings", optionalAuth, rejectViewerWrite, ctrl.postDrawing);
router.delete("/drawings/:id", optionalAuth, rejectViewerWrite, ctrl.removeDrawing);

// Pine Script Studio & Backtest History
router.get("/pine-scripts", optionalAuth, ctrl.getPineScripts);
router.post("/pine-scripts", optionalAuth, rejectViewerWrite, ctrl.postPineScript);
router.delete("/pine-scripts/:id", optionalAuth, rejectViewerWrite, ctrl.removePineScript);
router.post("/pine-scripts/backtest", optionalAuth, ctrl.runPineBacktest);
router.get("/backtest-runs", optionalAuth, ctrl.getBacktestRuns);

// Third-Party Broker Integration (AES-256 encrypted, paper-first)
router.get("/brokers", requireAuth, ctrl.getBrokers);
router.post("/brokers", requireAuth, rejectViewerWrite, ctrl.postBroker);
router.patch("/brokers/:id", requireAuth, rejectViewerWrite, ctrl.patchBroker);
router.delete("/brokers/:id", requireAuth, rejectViewerWrite, ctrl.removeBroker);

// Community & Trading Ideas
router.get("/ideas", optionalAuth, ctrl.getIdeas);
router.post("/ideas", optionalAuth, rejectViewerWrite, ctrl.postIdea);
router.post("/ideas/:id/like", optionalAuth, ctrl.postLikeIdea);
router.post("/ideas/:id/comments", optionalAuth, rejectViewerWrite, ctrl.postIdeaComment);

module.exports = router;
