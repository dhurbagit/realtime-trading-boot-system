const router = require("express").Router();
const {
  getPaperTrades,
  createPaperTrade,
  updatePaperTradeClose,
  getJournal,
  getAccount
} = require("../controllers/paperTrade.controller");
const { optionalAuth, rejectViewerWrite } = require("../middleware/auth.middleware");

router.use(optionalAuth);
router.get("/journal", getJournal);
router.get("/account", getAccount);
router.get("/", getPaperTrades);
router.post("/", rejectViewerWrite, createPaperTrade);
router.post("/:id/close", rejectViewerWrite, updatePaperTradeClose);

module.exports = router;
