const crypto = require("crypto");
const { prisma } = require("../config/db");

const BROKER_DRIVERS = [
  {
    type: "BINANCE_TESTNET",
    label: "Binance Spot Testnet (Free Real API Testing)",
    mode: "TESTNET",
    defaultEndpoint: "https://testnet.binance.vision",
    assetClasses: "Crypto Spot (Virtual Testnet Funds)",
    needsSecret: true,
    needsAccountRef: false,
    needsEndpoint: false
  },
  {
    type: "BINANCE_LIVE",
    label: "Binance Global (Real Money Spot API)",
    mode: "LIVE",
    defaultEndpoint: "https://api.binance.com",
    assetClasses: "Crypto Spot (Real Funds)",
    needsSecret: true,
    needsAccountRef: false,
    needsEndpoint: false
  },
  {
    type: "BINANCE_US_LIVE",
    label: "Binance.US (Real Money US Spot API)",
    mode: "LIVE",
    defaultEndpoint: "https://api.binance.us",
    assetClasses: "Crypto Spot US (Real Funds)",
    needsSecret: true,
    needsAccountRef: false,
    needsEndpoint: false
  },
  {
    type: "MT5_METAAPI",
    label: "MetaTrader 5 via MetaApi Cloud",
    mode: "LIVE",
    defaultEndpoint: "https://mt-client-api-v1.agiliumtrade.agiliumtrade.ai",
    assetClasses: "Forex, Gold (XAUUSD), Indices & Crypto CFDs",
    needsSecret: false,
    needsAccountRef: true,
    needsEndpoint: false
  },
  {
    type: "MT5_BRIDGE",
    label: "MetaTrader 5 via Self-Hosted MT5 Bridge",
    mode: "LIVE",
    defaultEndpoint: "http://127.0.0.1:8765",
    assetClasses: "Any MT5 Broker (Demo or Real Desktop Terminal)",
    needsSecret: false,
    needsAccountRef: true,
    needsEndpoint: true
  }
];

const DRIVER_MAP = new Map(BROKER_DRIVERS.map((d) => [d.type, d]));

function getEncryptionKey() {
  return crypto
    .createHash("sha256")
    .update(process.env.JWT_SECRET || "candlemind-broker-encryption-key")
    .digest();
}

function encryptSecret(plainText) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(String(plainText || ""), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

function decryptSecret(cipherText) {
  if (!cipherText || !String(cipherText).includes(":")) return "";
  const [ivHex, tagHex, dataHex] = String(cipherText).split(":");
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    getEncryptionKey(),
    Buffer.from(ivHex, "hex")
  );
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  return Buffer.concat([
    decipher.update(Buffer.from(dataHex, "hex")),
    decipher.final()
  ]).toString("utf8");
}

function serializeAccount(acc) {
  const driver = DRIVER_MAP.get(acc.brokerType) || BROKER_DRIVERS[0];
  return {
    id: acc.id,
    exchangeName: acc.exchangeName,
    brokerType: acc.brokerType,
    brokerLabel: driver.label,
    mode: driver.mode,
    endpointUrl: acc.endpointUrl || driver.defaultEndpoint,
    accountRef: acc.accountRef || null,
    serverName: acc.serverName || null,
    maxOrderUsd: Number(acc.maxOrderUsd || 100),
    killSwitch: Boolean(acc.killSwitch),
    isActive: Boolean(acc.isActive),
    apiKeyMasked: "Encrypted (AES-256-GCM)",
    createdAt: acc.createdAt
  };
}

function signBinanceQuery(paramsObj, apiSecret) {
  const query = new URLSearchParams(paramsObj).toString();
  const signature = crypto.createHmac("sha256", apiSecret).update(query).digest("hex");
  return `${query}&signature=${signature}`;
}

async function binanceSignedRequest({ baseUrl, path, method = "GET", params = {}, apiKey, apiSecret }) {
  const signedQuery = signBinanceQuery(
    { ...params, timestamp: Date.now(), recvWindow: 5000 },
    apiSecret
  );
  const url = `${baseUrl.replace(/\/$/, "")}${path}?${signedQuery}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  const res = await fetch(url, {
    method,
    headers: { "X-MBX-APIKEY": apiKey },
    signal: ctrl.signal
  });
  clearTimeout(timer);

  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }

  if (!res.ok) {
    throw new Error(json?.msg || json?.message || `Binance HTTP ${res.status}`);
  }
  return json;
}

async function mt5MetaApiRequest({ baseUrl, accountId, path, method = "GET", body = null, token }) {
  const url = `${baseUrl.replace(/\/$/, "")}/users/current/accounts/${encodeURIComponent(accountId)}${path}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  const res = await fetch(url, {
    method,
    headers: {
      "auth-token": token,
      "Content-Type": "application/json"
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: ctrl.signal
  });
  clearTimeout(timer);

  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  if (!res.ok) {
    throw new Error(json?.message || json?.error || `MetaApi MT5 HTTP ${res.status}`);
  }
  return json;
}

async function mt5BridgeRequest({ baseUrl, path, method = "GET", body = null, token }) {
  const url = `${baseUrl.replace(/\/$/, "")}${path}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json"
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: ctrl.signal
  });
  clearTimeout(timer);

  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  if (!res.ok) {
    throw new Error(json?.detail || json?.message || json?.error || `MT5 Bridge HTTP ${res.status}`);
  }
  return json;
}

async function listAccounts(userId) {
  const rows = await prisma.exchangeAccount.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" }
  });
  return {
    accounts: rows.map(serializeAccount),
    drivers: BROKER_DRIVERS
  };
}

async function createAccount(userId, payload) {
  const brokerType = String(payload.brokerType || "BINANCE_TESTNET").toUpperCase();
  const driver = DRIVER_MAP.get(brokerType);
  if (!driver) throw new Error(`Unsupported broker type: ${brokerType}`);

  const apiKey = String(payload.apiKey || "").trim();
  const apiSecret = String(payload.apiSecret || "").trim();
  const accountRef = String(payload.accountRef || "").trim();
  const endpointUrl = String(payload.endpointUrl || driver.defaultEndpoint).trim();
  const serverName = String(payload.serverName || "").trim();
  const maxOrderUsd = Math.max(5, Number(payload.maxOrderUsd || 100));

  if (!apiKey) throw new Error(driver.needsSecret ? "API Key is required" : "MT5 Auth Token is required");
  if (driver.needsSecret && !apiSecret) throw new Error("API Secret is required for Binance");
  if (driver.needsAccountRef && !accountRef) throw new Error("MT5 Account ID / Login is required");

  const created = await prisma.exchangeAccount.create({
    data: {
      userId,
      exchangeName: String(payload.exchangeName || driver.label).trim(),
      brokerType,
      endpointUrl,
      accountRef: accountRef || null,
      serverName: serverName || null,
      apiKeyEncrypted: encryptSecret(apiKey),
      apiSecretEncrypted: encryptSecret(apiSecret || "mt5-token-auth"),
      maxOrderUsd,
      killSwitch: false,
      isActive: true
    }
  });

  return serializeAccount(created);
}

async function toggleKillSwitch(userId, id, killSwitch) {
  const existing = await prisma.exchangeAccount.findUnique({ where: { id: Number(id) } });
  if (!existing || existing.userId !== userId) throw new Error("Broker account not found");

  const updated = await prisma.exchangeAccount.update({
    where: { id: Number(id) },
    data: { killSwitch: Boolean(killSwitch) }
  });
  return serializeAccount(updated);
}

async function deleteAccount(userId, id) {
  const existing = await prisma.exchangeAccount.findUnique({ where: { id: Number(id) } });
  if (!existing || existing.userId !== userId) throw new Error("Broker account not found");
  await prisma.exchangeAccount.delete({ where: { id: Number(id) } });
  return { deleted: true, id: Number(id) };
}

async function verifyAccount(userId, id) {
  const acc = await prisma.exchangeAccount.findUnique({ where: { id: Number(id) } });
  if (!acc || acc.userId !== userId) throw new Error("Broker account not found");

  const driver = DRIVER_MAP.get(acc.brokerType) || BROKER_DRIVERS[0];
  const baseUrl = acc.endpointUrl || driver.defaultEndpoint;
  const apiKey = decryptSecret(acc.apiKeyEncrypted);
  const apiSecret = decryptSecret(acc.apiSecretEncrypted);

  if (acc.brokerType.startsWith("BINANCE")) {
    const info = await binanceSignedRequest({
      baseUrl,
      path: "/api/v3/account",
      method: "GET",
      apiKey,
      apiSecret
    });

    const balances = (info.balances || [])
      .filter((b) => Number(b.free) > 0 || Number(b.locked) > 0)
      .slice(0, 12)
      .map((b) => ({ asset: b.asset, free: Number(b.free), locked: Number(b.locked) }));

    return {
      connected: true,
      brokerType: acc.brokerType,
      mode: driver.mode,
      canTrade: Boolean(info.canTrade),
      accountType: info.accountType || "SPOT",
      balances,
      checkedAt: new Date().toISOString()
    };
  }

  if (acc.brokerType === "MT5_METAAPI") {
    const info = await mt5MetaApiRequest({
      baseUrl,
      accountId: acc.accountRef,
      path: "/account-information",
      method: "GET",
      token: apiKey
    });
    return {
      connected: true,
      brokerType: acc.brokerType,
      mode: info.type === "ACCOUNT_TRADE_MODE_DEMO" ? "DEMO" : "LIVE",
      broker: info.broker,
      server: info.server,
      currency: info.currency,
      balance: Number(info.balance || 0),
      equity: Number(info.equity || 0),
      freeMargin: Number(info.freeMargin || 0),
      leverage: info.leverage,
      checkedAt: new Date().toISOString()
    };
  }

  if (acc.brokerType === "MT5_BRIDGE") {
    const info = await mt5BridgeRequest({
      baseUrl,
      path: "/account",
      method: "GET",
      token: apiKey
    });
    return {
      connected: true,
      brokerType: acc.brokerType,
      mode: info.trade_mode || "MT5",
      broker: info.company || acc.exchangeName,
      server: info.server || acc.serverName,
      currency: info.currency || "USD",
      balance: Number(info.balance || 0),
      equity: Number(info.equity || 0),
      freeMargin: Number(info.margin_free || info.freeMargin || 0),
      leverage: info.leverage,
      checkedAt: new Date().toISOString()
    };
  }

  throw new Error("Unsupported broker verification driver");
}

async function executeBrokerOrder(userId, payload) {
  const {
    exchangeAccountId,
    symbol,
    side,
    quantity,
    stopLoss = null,
    takeProfit = null,
    dryRun = true,
    confirmLiveExecution = false
  } = payload;

  const acc = await prisma.exchangeAccount.findUnique({ where: { id: Number(exchangeAccountId) } });
  if (!acc || acc.userId !== userId) throw new Error("Connected broker account not found");

  if (acc.killSwitch) {
    throw new Error("Emergency Kill Switch is ON for this broker account. Disable Kill Switch before placing orders.");
  }

  const normalizedSide = String(side || "").toUpperCase();
  if (!["BUY", "SELL"].includes(normalizedSide)) throw new Error("Order side must be BUY or SELL");

  const normalizedSymbol = String(symbol || "BTCUSDT").toUpperCase().trim();
  const qty = Number(quantity);
  if (!Number.isFinite(qty) || qty <= 0) throw new Error("Order quantity must be greater than 0");

  const driver = DRIVER_MAP.get(acc.brokerType) || BROKER_DRIVERS[0];
  const isRealMoney = driver.mode === "LIVE" && !dryRun;

  if (isRealMoney && !confirmLiveExecution) {
    throw new Error("Safety Gate: Live real-money execution requires explicit confirmation checkbox.");
  }

  // Estimate USD order value for Binance spot pairs to enforce maxOrderUsd safety cap
  let estimatedPrice = null;
  const dbSym = await prisma.symbol.findUnique({ where: { name: normalizedSymbol } });
  if (dbSym) {
    const latestCandle = await prisma.candle.findFirst({
      where: { symbolId: dbSym.id },
      orderBy: { openTime: "desc" }
    });
    if (latestCandle) estimatedPrice = Number(latestCandle.close);
  }

  if (estimatedPrice && acc.brokerType.startsWith("BINANCE")) {
    const estNotional = estimatedPrice * qty;
    const maxCap = Number(acc.maxOrderUsd || 100);
    if (!dryRun && estNotional > maxCap) {
      throw new Error(
        `Safety Cap Exceeded: Estimated order value ($${estNotional.toFixed(2)}) exceeds your broker Max Order Cap ($${maxCap.toFixed(2)}).`
      );
    }
  }

  const baseUrl = acc.endpointUrl || driver.defaultEndpoint;
  const apiKey = decryptSecret(acc.apiKeyEncrypted);
  const apiSecret = decryptSecret(acc.apiSecretEncrypted);

  try {
    let responseData = null;
    let externalOrderId = null;
    let executedPrice = estimatedPrice;

    if (acc.brokerType.startsWith("BINANCE")) {
      const path = dryRun ? "/api/v3/order/test" : "/api/v3/order";
      responseData = await binanceSignedRequest({
        baseUrl,
        path,
        method: "POST",
        params: {
          symbol: normalizedSymbol,
          side: normalizedSide,
          type: "MARKET",
          quantity: String(qty)
        },
        apiKey,
        apiSecret
      });

      externalOrderId = responseData?.orderId ? String(responseData.orderId) : dryRun ? "DRY_RUN_VALID" : null;
      if (responseData?.fills?.length) {
        executedPrice = Number(responseData.fills[0].price);
      }
    } else if (acc.brokerType === "MT5_METAAPI") {
      if (dryRun) {
        await verifyAccount(userId, acc.id);
        responseData = { dryRun: true, message: "MT5 MetaApi account verified and ready for execution" };
        externalOrderId = "MT5_DRY_RUN_VALID";
      } else {
        const tradeBody = {
          actionType: normalizedSide === "BUY" ? "ORDER_TYPE_BUY" : "ORDER_TYPE_SELL",
          symbol: normalizedSymbol,
          volume: qty
        };
        if (stopLoss && Number(stopLoss) > 0) tradeBody.stopLoss = Number(stopLoss);
        if (takeProfit && Number(takeProfit) > 0) tradeBody.takeProfit = Number(takeProfit);

        responseData = await mt5MetaApiRequest({
          baseUrl,
          accountId: acc.accountRef,
          path: "/trade",
          method: "POST",
          body: tradeBody,
          token: apiKey
        });
        externalOrderId = responseData?.orderId ? String(responseData.orderId) : null;
      }
    } else if (acc.brokerType === "MT5_BRIDGE") {
      responseData = await mt5BridgeRequest({
        baseUrl,
        path: dryRun ? "/order/validate" : "/order",
        method: "POST",
        body: {
          symbol: normalizedSymbol,
          side: normalizedSide,
          volume: qty,
          stop_loss: stopLoss ? Number(stopLoss) : null,
          take_profit: takeProfit ? Number(takeProfit) : null,
          dry_run: Boolean(dryRun)
        },
        token: apiKey
      });
      externalOrderId = responseData?.order_id ? String(responseData.order_id) : dryRun ? "MT5_BRIDGE_VALID" : null;
      if (responseData?.price) executedPrice = Number(responseData.price);
    }

    const log = await prisma.liveOrderLog.create({
      data: {
        userId,
        exchangeAccountId: acc.id,
        brokerType: acc.brokerType,
        symbol: normalizedSymbol,
        side: normalizedSide,
        orderType: "MARKET",
        quantity: qty,
        requestedPrice: estimatedPrice,
        executedPrice,
        stopLoss: stopLoss ? Number(stopLoss) : null,
        takeProfit: takeProfit ? Number(takeProfit) : null,
        externalOrderId,
        status: dryRun ? "VALIDATED_DRY_RUN" : "FILLED_SUBMITTED",
        mode: dryRun ? "DRY_RUN" : driver.mode,
        responseRaw: JSON.stringify(responseData || {}).slice(0, 2000)
      }
    });

    return { log, response: responseData };
  } catch (err) {
    await prisma.liveOrderLog.create({
      data: {
        userId,
        exchangeAccountId: acc.id,
        brokerType: acc.brokerType,
        symbol: normalizedSymbol,
        side: normalizedSide,
        orderType: "MARKET",
        quantity: qty,
        requestedPrice: estimatedPrice,
        stopLoss: stopLoss ? Number(stopLoss) : null,
        takeProfit: takeProfit ? Number(takeProfit) : null,
        status: "FAILED",
        mode: dryRun ? "DRY_RUN" : driver.mode,
        errorMessage: err.message
      }
    });
    throw err;
  }
}

async function listOrderLogs(userId) {
  return prisma.liveOrderLog.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: 40,
    include: {
      exchangeAccount: { select: { id: true, exchangeName: true, brokerType: true } }
    }
  });
}

module.exports = {
  BROKER_DRIVERS,
  listAccounts,
  createAccount,
  toggleKillSwitch,
  deleteAccount,
  verifyAccount,
  executeBrokerOrder,
  listOrderLogs
};
