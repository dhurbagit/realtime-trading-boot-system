const { runBacktest } = require("../services/backtest.service");
const { success, error } = require("../utils/response");

async function run(req, res) {
  try {
    return success(res, await runBacktest(req.body), "Backtest complete");
  } catch (err) {
    return error(res, err.message, 400);
  }
}

module.exports = { run };
