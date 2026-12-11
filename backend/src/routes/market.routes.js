const router = require("express").Router();
const {
  getSymbols,
  getCandles,
  getHistory,
  getOptions,
  getRegions,
  testRegion
} = require("../controllers/market.controller");

router.get("/symbols", getSymbols);
router.get("/options", getOptions);
router.get("/regions", getRegions);
router.post("/test-region", testRegion);
router.get("/candles", getCandles);
router.get("/history", getHistory);

module.exports = router;
