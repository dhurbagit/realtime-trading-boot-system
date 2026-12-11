const brokerSvc = require("../services/brokerExecution.service");
const { success, error } = require("../utils/response");

async function getAccounts(req, res) {
  try {
    return success(res, await brokerSvc.listAccounts(req.user.id));
  } catch (err) {
    return error(res, err.message);
  }
}

async function postAccount(req, res) {
  try {
    return success(res, await brokerSvc.createAccount(req.user.id, req.body), "Broker / MT5 account linked");
  } catch (err) {
    return error(res, err.message, 400);
  }
}

async function verifyBroker(req, res) {
  try {
    return success(res, await brokerSvc.verifyAccount(req.user.id, req.params.id), "Live broker account verified");
  } catch (err) {
    return error(res, err.message, 400);
  }
}

async function patchKillSwitch(req, res) {
  try {
    return success(
      res,
      await brokerSvc.toggleKillSwitch(req.user.id, req.params.id, req.body.killSwitch),
      "Kill switch updated"
    );
  } catch (err) {
    return error(res, err.message, 400);
  }
}

async function removeAccount(req, res) {
  try {
    return success(res, await brokerSvc.deleteAccount(req.user.id, req.params.id), "Broker disconnected");
  } catch (err) {
    return error(res, err.message, 400);
  }
}

async function postOrder(req, res) {
  try {
    const result = await brokerSvc.executeBrokerOrder(req.user.id, req.body);
    return success(
      res,
      result,
      req.body?.dryRun ? "Order validated against broker API (Dry Run)" : "Order submitted to broker"
    );
  } catch (err) {
    return error(res, err.message, 400);
  }
}

async function getOrders(req, res) {
  try {
    return success(res, await brokerSvc.listOrderLogs(req.user.id));
  } catch (err) {
    return error(res, err.message);
  }
}

module.exports = {
  getAccounts,
  postAccount,
  verifyBroker,
  patchKillSwitch,
  removeAccount,
  postOrder,
  getOrders
};
