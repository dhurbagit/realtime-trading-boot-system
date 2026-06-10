const { getSettings, saveSettings } = require("../services/settings.service");
const { success, error } = require("../utils/response");

async function readSettings(req, res) {
  try {
    return success(res, await getSettings(req.user?.id || null));
  } catch (err) {
    return error(res, err.message);
  }
}

async function updateSettings(req, res) {
  try {
    return success(res, await saveSettings(req.user?.id || null, req.body), "Settings saved");
  } catch (err) {
    return error(res, err.message, 400);
  }
}

module.exports = { readSettings, updateSettings };
