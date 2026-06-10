const router = require("express").Router();
const { getSymbols, getCandles, getHistory, getOptions } = require("../controllers/market.controller");

router.get("/symbols", getSymbols);
router.get("/options", getOptions);
router.get("/candles", getCandles);
router.get("/history", getHistory);

module.exports = router;
