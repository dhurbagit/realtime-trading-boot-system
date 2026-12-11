const tv = require("../services/tradingview.service");
const { success, error } = require("../utils/response");

async function screener(req, res) {
  try {
    let data = await tv.getLiveScreener();
    if (!data.rows.length) {
      await tv.syncLiveMarketSnapshots(req.app.get("io"));
      data = await tv.getLiveScreener();
    }
    return success(res, data);
  } catch (err) {
    return error(res, err.message);
  }
}

async function refreshScreener(req, res) {
  try {
    await tv.syncLiveMarketSnapshots(req.app.get("io"));
    return success(res, await tv.getLiveScreener(), "Live screener snapshot saved to database");
  } catch (err) {
    return error(res, err.message);
  }
}

async function screenerHistory(req, res) {
  try {
    const data = await tv.getScreenerHistory(req.query.symbol, req.query.limit);
    return success(res, data);
  } catch (err) {
    return error(res, err.message);
  }
}

async function getAlerts(req, res) {
  try {
    return success(res, await tv.listAlerts(req.user?.id || null));
  } catch (err) {
    return error(res, err.message);
  }
}

async function postAlert(req, res) {
  try {
    const alert = await tv.createAlert(req.user?.id || null, req.body);
    return success(res, alert, "Server-side alert created");
  } catch (err) {
    return error(res, err.message, 400);
  }
}

async function removeAlert(req, res) {
  try {
    return success(res, await tv.deleteAlert(req.user?.id || null, req.params.id), "Alert removed");
  } catch (err) {
    return error(res, err.message, 400);
  }
}

async function getDrawings(req, res) {
  try {
    return success(res, await tv.listDrawings(req.query.symbol, req.query.interval));
  } catch (err) {
    return error(res, err.message);
  }
}

async function postDrawing(req, res) {
  try {
    return success(res, await tv.createDrawing(req.user?.id || null, req.body), "Drawing saved");
  } catch (err) {
    return error(res, err.message, 400);
  }
}

async function removeDrawing(req, res) {
  try {
    return success(res, await tv.deleteDrawing(req.params.id), "Drawing deleted");
  } catch (err) {
    return error(res, err.message, 400);
  }
}

async function getPineScripts(req, res) {
  try {
    return success(res, await tv.listPineScripts(req.user?.id || null));
  } catch (err) {
    return error(res, err.message);
  }
}

async function postPineScript(req, res) {
  try {
    return success(res, await tv.savePineScript(req.user?.id || null, req.body), "Pine Script saved");
  } catch (err) {
    return error(res, err.message, 400);
  }
}

async function removePineScript(req, res) {
  try {
    return success(res, await tv.deletePineScript(req.params.id), "Pine Script deleted");
  } catch (err) {
    return error(res, err.message, 400);
  }
}

async function runPineBacktest(req, res) {
  try {
    const result = await tv.runPineScriptBacktest({
      ...req.body,
      userId: req.user?.id || null
    });
    return success(res, result, "Pine Script backtest completed on live database history");
  } catch (err) {
    return error(res, err.message, 400);
  }
}

async function getBacktestRuns(req, res) {
  try {
    return success(res, await tv.listBacktestRuns(req.user?.id || null));
  } catch (err) {
    return error(res, err.message);
  }
}

async function getBrokers(req, res) {
  try {
    return success(res, await tv.listBrokerAccounts(req.user?.id || null));
  } catch (err) {
    return error(res, err.message);
  }
}

async function postBroker(req, res) {
  try {
    return success(res, await tv.linkBrokerAccount(req.user?.id, req.body), "Broker linked with AES-256 encryption");
  } catch (err) {
    return error(res, err.message, 400);
  }
}

async function patchBroker(req, res) {
  try {
    return success(
      res,
      await tv.toggleBrokerAccount(req.user?.id, req.params.id, req.body.isActive),
      "Broker status updated"
    );
  } catch (err) {
    return error(res, err.message, 400);
  }
}

async function removeBroker(req, res) {
  try {
    return success(res, await tv.deleteBrokerAccount(req.user?.id, req.params.id), "Broker disconnected");
  } catch (err) {
    return error(res, err.message, 400);
  }
}

async function getIdeas(req, res) {
  try {
    return success(res, await tv.listIdeas({ symbol: req.query.symbol, bias: req.query.bias }));
  } catch (err) {
    return error(res, err.message);
  }
}

async function postIdea(req, res) {
  try {
    return success(res, await tv.createIdea(req.user?.id || null, req.body), "Trading idea published");
  } catch (err) {
    return error(res, err.message, 400);
  }
}

async function postLikeIdea(req, res) {
  try {
    return success(res, await tv.likeIdea(req.params.id), "Idea liked");
  } catch (err) {
    return error(res, err.message, 400);
  }
}

async function postIdeaComment(req, res) {
  try {
    return success(res, await tv.addIdeaComment(req.user?.id || null, req.params.id, req.body.content), "Comment added");
  } catch (err) {
    return error(res, err.message, 400);
  }
}

module.exports = {
  screener,
  refreshScreener,
  screenerHistory,
  getAlerts,
  postAlert,
  removeAlert,
  getDrawings,
  postDrawing,
  removeDrawing,
  getPineScripts,
  postPineScript,
  removePineScript,
  runPineBacktest,
  getBacktestRuns,
  getBrokers,
  postBroker,
  patchBroker,
  removeBroker,
  getIdeas,
  postIdea,
  postLikeIdea,
  postIdeaComment
};
