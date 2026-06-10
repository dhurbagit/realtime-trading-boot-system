const router = require("express").Router();
const { getLatestSignals, analyzeSignal } = require("../controllers/signal.controller");
const { optionalAuth } = require("../middleware/auth.middleware");

router.get("/", getLatestSignals);
router.post("/:id/analyze", optionalAuth, analyzeSignal);

module.exports = router;
