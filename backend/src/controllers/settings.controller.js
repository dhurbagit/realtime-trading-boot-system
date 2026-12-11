const { getSettings, saveSettings } = require("../services/settings.service");
const { getBotRules, saveBotRules, emitTestBotAlert } = require("../services/alertEngine.service");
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

async function readBotRules(req, res) {
  try {
    return success(res, await getBotRules(req.user?.id || null));
  } catch (err) {
    return error(res, err.message);
  }
}

async function updateBotRules(req, res) {
  try {
    return success(res, await saveBotRules(req.user?.id || null, req.body), "Bot alert rules saved");
  } catch (err) {
    return error(res, err.message, 400);
  }
}

async function triggerTestAlert(req, res) {
  try {
    const payload = await emitTestBotAlert(req.app.get("io"), req.body || {});
    return success(res, payload, "Live test alert sent");
  } catch (err) {
    return error(res, err.message, 400);
  }
}

module.exports = {
  readSettings,
  updateSettings,
  readBotRules,
  updateBotRules,
  triggerTestAlert
};
