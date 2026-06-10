const { getAnalyticsSummary } = require("../services/analytics.service");
const { success, error } = require("../utils/response");

async function summary(req, res) {
  try {
    return success(res, await getAnalyticsSummary(req.user?.id || null));
  } catch (err) {
    return error(res, err.message);
  }
}

module.exports = { summary };
