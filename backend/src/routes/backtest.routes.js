const router = require("express").Router();
const { run } = require("../controllers/backtest.controller");

router.post("/run", run);

module.exports = router;
