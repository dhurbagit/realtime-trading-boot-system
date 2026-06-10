const router = require("express").Router();
const {
  getPaperTrades,
  createPaperTrade,
  updatePaperTradeClose,
  getJournal,
  getAccount
} = require("../controllers/paperTrade.controller");
const { optionalAuth } = require("../middleware/auth.middleware");

router.use(optionalAuth);
router.get("/journal", getJournal);
router.get("/account", getAccount);
router.get("/", getPaperTrades);
router.post("/", createPaperTrade);
router.post("/:id/close", updatePaperTradeClose);

module.exports = router;
