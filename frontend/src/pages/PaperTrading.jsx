import { useEffect, useState } from "react";
import {
  disconnectBrokerAccount,
  getBrokerAccounts,
  getBrokerOrderLogs,
  linkBrokerAccount,
  setBrokerKillSwitch,
  submitBrokerOrder,
  verifyBrokerAccount
} from "../api/brokerApi";
import { getPaperAccount, getPaperTrades } from "../api/paperTradeApi";
import { useBotAlerts } from "../context/BotAlertContext.jsx";
import { useRegion } from "../context/RegionContext.jsx";
import { playSystemAlertSound, unlockAlertAudio } from "../utils/alertSound";

function PaperTrading() {
  const { region, formatLocalMoney, formatRegionTime } = useRegion();
  const botAlerts = useBotAlerts();

  const [trades, setTrades] = useState([]);
  const [account, setAccount] = useState(null);

  const [drivers, setDrivers] = useState([]);
  const [brokers, setBrokers] = useState([]);
  const [orderLogs, setOrderLogs] = useState([]);
  const [verifiedMap, setVerifiedMap] = useState({});
  const [verifyingId, setVerifyingId] = useState(null);

  const [brokerForm, setBrokerForm] = useState({
    brokerType: "BINANCE_TESTNET",
    exchangeName: "",
    apiKey: "",
    apiSecret: "",
    accountRef: "",
    serverName: "",
    endpointUrl: "",
    maxOrderUsd: 100
  });
  const [brokerMsg, setBrokerMsg] = useState("");
  const [brokerErr, setBrokerErr] = useState("");

  const [orderForm, setOrderForm] = useState({
    exchangeAccountId: "",
    symbol: "BTCUSDT",
    quantity: 0.001,
    stopLoss: "",
    takeProfit: "",
    confirmLiveExecution: false
  });
  const [orderBusy, setOrderBusy] = useState(null);
  const [orderMsg, setOrderMsg] = useState("");
  const [orderErr, setOrderErr] = useState("");

  async function loadAll() {
    const [tr, acc, brData, logs] = await Promise.all([
      getPaperTrades().catch(() => []),
      getPaperAccount().catch(() => null),
      getBrokerAccounts().catch(() => ({ accounts: [], drivers: [] })),
      getBrokerOrderLogs().catch(() => [])
    ]);
    setTrades(tr);
    setAccount(acc);
    setDrivers(brData.drivers || []);
    setBrokers(brData.accounts || []);
    setOrderLogs(logs || []);
    if (brData.accounts?.length && !orderForm.exchangeAccountId) {
      setOrderForm((prev) => ({ ...prev, exchangeAccountId: String(brData.accounts[0].id) }));
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  const selectedDriver = drivers.find((d) => d.type === brokerForm.brokerType) || {
    type: "BINANCE_TESTNET",
    label: "Binance Spot Testnet",
    needsSecret: true,
    needsAccountRef: false,
    needsEndpoint: false,
    defaultEndpoint: "https://testnet.binance.vision"
  };

  async function handleLinkBroker(event) {
    event.preventDefault();
    setBrokerMsg("");
    setBrokerErr("");
    try {
      const created = await linkBrokerAccount({
        ...brokerForm,
        exchangeName: brokerForm.exchangeName.trim() || selectedDriver.label
      });
      setBrokerForm((prev) => ({
        ...prev,
        exchangeName: "",
        apiKey: "",
        apiSecret: "",
        accountRef: "",
        serverName: "",
        endpointUrl: ""
      }));
      setBrokerMsg(`${created.exchangeName} linked securely with AES-256 encryption. Click "Verify & Fetch Balance" to test live connectivity.`);
      loadAll();
    } catch (err) {
      setBrokerErr(err.response?.data?.message || "Could not link broker account.");
    }
  }

  async function handleVerify(id) {
    setVerifyingId(id);
    setBrokerErr("");
    setBrokerMsg("");
    try {
      const info = await verifyBrokerAccount(id);
      setVerifiedMap((prev) => ({ ...prev, [id]: info }));
      setBrokerMsg("Live broker API verified successfully!");
    } catch (err) {
      setBrokerErr(err.response?.data?.message || "Broker verification failed. Check API key, permissions, or bridge URL.");
    } finally {
      setVerifyingId(null);
    }
  }

  async function handleKillSwitch(broker) {
    try {
      await setBrokerKillSwitch(broker.id, !broker.killSwitch);
      loadAll();
    } catch (err) {
      setBrokerErr(err.response?.data?.message || "Could not update kill switch.");
    }
  }

  async function handleDisconnect(id) {
    try {
      await disconnectBrokerAccount(id);
      loadAll();
    } catch (err) {
      setBrokerErr(err.response?.data?.message || "Could not disconnect broker.");
    }
  }

  async function handleBrokerOrder(side, dryRun) {
    unlockAlertAudio();
    setOrderBusy(`${side}-${dryRun ? "dry" : "live"}`);
    setOrderMsg("");
    setOrderErr("");
    try {
      const res = await submitBrokerOrder({
        exchangeAccountId: Number(orderForm.exchangeAccountId),
        symbol: orderForm.symbol,
        side,
        quantity: Number(orderForm.quantity),
        stopLoss: orderForm.stopLoss ? Number(orderForm.stopLoss) : null,
        takeProfit: orderForm.takeProfit ? Number(orderForm.takeProfit) : null,
        dryRun,
        confirmLiveExecution: orderForm.confirmLiveExecution
      });
      if (botAlerts?.soundEnabled !== false) playSystemAlertSound({ force: true });
      setOrderMsg(
        dryRun
          ? `Dry-Run Validated (${side} ${orderForm.symbol}) · Ref: ${res.log?.externalOrderId || "OK"}`
          : `Order Submitted (${side} ${orderForm.symbol}) · Order ID: ${res.log?.externalOrderId || res.log?.id}`
      );
      loadAll();
    } catch (err) {
      setOrderErr(err.response?.data?.message || "Broker order failed.");
      loadAll();
    } finally {
      setOrderBusy(null);
    }
  }

  const activeOrderBroker = brokers.find((b) => String(b.id) === String(orderForm.exchangeAccountId));

  return (
    <div className="page-stack">
      {/* 1. Real-World Broker & MT5 Connection Manager */}
      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="label">Real-World Execution · Binance Spot &amp; MetaTrader 5 (MT5)</p>
            <h2>Live Broker &amp; MT5 Integration Hub</h2>
          </div>
        </div>
        <p className="helper-text">
          Connect a real crypto exchange API (<strong>Binance Spot Testnet</strong>, <strong>Binance Global</strong>, <strong>Binance.US</strong>) or <strong>MetaTrader 5 (MT5)</strong> via MetaApi Cloud / Self-Hosted Bridge. Note: MT5 is a trading terminal (not a payment processor) — deposits and withdrawals always happen inside your broker&apos;s website.
        </p>

        <form className="settings-grid" onSubmit={handleLinkBroker}>
          <label>
            Broker / Exchange Driver
            <select
              value={brokerForm.brokerType}
              onChange={(e) => setBrokerForm({ ...brokerForm, brokerType: e.target.value })}
            >
              {(drivers.length
                ? drivers
                : [
                    { type: "BINANCE_TESTNET", label: "Binance Spot Testnet (Free Real API Testing)" },
                    { type: "BINANCE_LIVE", label: "Binance Global (Real Money Spot API)" },
                    { type: "BINANCE_US_LIVE", label: "Binance.US (Real Money US Spot API)" },
                    { type: "MT5_METAAPI", label: "MetaTrader 5 via MetaApi Cloud" },
                    { type: "MT5_BRIDGE", label: "MetaTrader 5 via Self-Hosted MT5 Bridge" }
                  ]
              ).map((d) => (
                <option key={d.type} value={d.type}>
                  {d.label}
                </option>
              ))}
            </select>
          </label>

          <label>
            Account Label (Optional)
            <input
              placeholder="e.g. My Exness MT5 Demo / Binance Spot"
              value={brokerForm.exchangeName}
              onChange={(e) => setBrokerForm({ ...brokerForm, exchangeName: e.target.value })}
            />
          </label>

          <label>
            {selectedDriver.needsSecret ? "Exchange API Key" : "MT5 Auth Token"}
            <input
              type="password"
              required
              placeholder={selectedDriver.needsSecret ? "Paste Binance API key" : "Paste MetaApi or MT5 Bridge token"}
              value={brokerForm.apiKey}
              onChange={(e) => setBrokerForm({ ...brokerForm, apiKey: e.target.value })}
            />
          </label>

          {selectedDriver.needsSecret && (
            <label>
              Exchange API Secret
              <input
                type="password"
                required
                placeholder="Paste Binance API secret"
                value={brokerForm.apiSecret}
                onChange={(e) => setBrokerForm({ ...brokerForm, apiSecret: e.target.value })}
              />
            </label>
          )}

          {selectedDriver.needsAccountRef && (
            <label>
              MT5 Account ID / Login
              <input
                required
                placeholder="e.g. MetaApi Account ID or MT5 Login"
                value={brokerForm.accountRef}
                onChange={(e) => setBrokerForm({ ...brokerForm, accountRef: e.target.value })}
              />
            </label>
          )}

          {selectedDriver.needsAccountRef && (
            <label>
              MT5 Broker Server (Optional)
              <input
                placeholder="e.g. Exness-MT5Trial / ICMarkets-Demo"
                value={brokerForm.serverName}
                onChange={(e) => setBrokerForm({ ...brokerForm, serverName: e.target.value })}
              />
            </label>
          )}

          {selectedDriver.needsEndpoint && (
            <label>
              MT5 Bridge URL
              <input
                required
                placeholder="http://127.0.0.1:8765"
                value={brokerForm.endpointUrl}
                onChange={(e) => setBrokerForm({ ...brokerForm, endpointUrl: e.target.value })}
              />
            </label>
          )}

          <label>
            Max Order Safety Cap (USD)
            <input
              type="number"
              min="5"
              step="5"
              value={brokerForm.maxOrderUsd}
              onChange={(e) => setBrokerForm({ ...brokerForm, maxOrderUsd: Number(e.target.value) })}
            />
          </label>

          <button type="submit" className="btn-primary">
            Link Broker / MT5 Account
          </button>
        </form>

        {brokerMsg && <p className="success-text">{brokerMsg}</p>}
        {brokerErr && <p className="error-text">{brokerErr}</p>}

        <div className="table-list" style={{ marginTop: 12 }}>
          {brokers.map((b) => {
            const liveInfo = verifiedMap[b.id];
            return (
              <div key={b.id} className="idea-card">
                <div className="trade-row" style={{ borderTop: "none", padding: 0 }}>
                  <div>
                    <div className="chart-heading-row">
                      <strong>{b.exchangeName}</strong>
                      <span className={`rating-badge ${b.mode === "LIVE" ? "sell" : "buy"}`}>
                        {b.brokerType}
                      </span>
                      {b.killSwitch && <span className="rating-badge sell">KILL SWITCH ON</span>}
                    </div>
                    <span>
                      Cap: ${b.maxOrderUsd} · {b.apiKeyMasked}
                      {b.accountRef ? ` · Account: ${b.accountRef}` : ""}
                      {b.serverName ? ` · Server: ${b.serverName}` : ""}
                    </span>
                  </div>
                  <div className="ai-header-meta">
                    <button
                      type="button"
                      className="btn-sm btn-primary"
                      disabled={verifyingId === b.id}
                      onClick={() => handleVerify(b.id)}
                    >
                      {verifyingId === b.id ? "Checking..." : "Verify & Fetch Balance"}
                    </button>
                    <button
                      type="button"
                      className={b.killSwitch ? "btn-sm btn-buy-outline" : "btn-sm btn-danger"}
                      onClick={() => handleKillSwitch(b)}
                    >
                      {b.killSwitch ? "Resume Orders" : "Kill Switch"}
                    </button>
                    <button type="button" className="btn-sm" onClick={() => handleDisconnect(b.id)}>
                      Disconnect
                    </button>
                  </div>
                </div>

                {liveInfo && (
                  <div className="ai-response-box" style={{ marginTop: 6 }}>
                    {liveInfo.balances ? (
                      <p className="reason">
                        <strong>Live Exchange Connected ({liveInfo.mode})</strong> · Trading Enabled:{" "}
                        {liveInfo.canTrade ? "Yes" : "No"} · Balances:{" "}
                        {liveInfo.balances.length
                          ? liveInfo.balances.map((x) => `${x.asset}: ${x.free}`).join(" · ")
                          : "0.00"}
                      </p>
                    ) : (
                      <p className="reason">
                        <strong>Live MT5 Connected ({liveInfo.mode})</strong> · Broker: {liveInfo.broker} ·
                        Balance: <strong>{liveInfo.balance} {liveInfo.currency}</strong> · Equity:{" "}
                        <strong>{liveInfo.equity} {liveInfo.currency}</strong> · Free Margin:{" "}
                        {liveInfo.freeMargin} · Leverage: 1:{liveInfo.leverage}
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
          {!brokers.length && (
            <p className="empty">
              No live broker or MT5 account linked yet. Start with free Binance Spot Testnet or an MT5 Demo account above!
            </p>
          )}
        </div>
      </section>

      {/* 2. Live / Testnet Order Execution Ticket with Mandatory Confirmation */}
      {brokers.length > 0 && (
        <section className="panel">
          <div className="panel-header">
            <div>
              <p className="label">Safety-Gated Real / Testnet Execution</p>
              <h2>Execute Broker / MT5 Order</h2>
            </div>
            {activeOrderBroker && (
              <span className={`rating-badge ${activeOrderBroker.mode === "LIVE" ? "sell" : "buy"}`}>
                {activeOrderBroker.exchangeName} · Cap ${activeOrderBroker.maxOrderUsd}
              </span>
            )}
          </div>

          <div className="settings-grid">
            <label>
              Connected Broker / MT5 Account
              <select
                value={orderForm.exchangeAccountId}
                onChange={(e) => setOrderForm({ ...orderForm, exchangeAccountId: e.target.value })}
              >
                {brokers.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.exchangeName} ({b.brokerType})
                  </option>
                ))}
              </select>
            </label>
            <label>
              Symbol (Crypto or MT5 Pair)
              <input
                placeholder="BTCUSDT, ETHUSDT, XAUUSD, EURUSD"
                value={orderForm.symbol}
                onChange={(e) => setOrderForm({ ...orderForm, symbol: e.target.value.toUpperCase() })}
              />
            </label>
            <label>
              Quantity (Units or MT5 Lots)
              <input
                type="number"
                step="0.0001"
                min="0.0001"
                value={orderForm.quantity}
                onChange={(e) => setOrderForm({ ...orderForm, quantity: e.target.value })}
              />
            </label>
            <label>
              Stop Loss (MT5 Optional)
              <input
                type="number"
                step="any"
                placeholder="Optional SL"
                value={orderForm.stopLoss}
                onChange={(e) => setOrderForm({ ...orderForm, stopLoss: e.target.value })}
              />
            </label>
            <label>
              Take Profit (MT5 Optional)
              <input
                type="number"
                step="any"
                placeholder="Optional TP"
                value={orderForm.takeProfit}
                onChange={(e) => setOrderForm({ ...orderForm, takeProfit: e.target.value })}
              />
            </label>
          </div>

          <div className="ai-header-meta" style={{ marginTop: 12 }}>
            <label className="checkbox-label" style={{ padding: "7px 10px" }}>
              <input
                type="checkbox"
                checked={orderForm.confirmLiveExecution}
                onChange={(e) => setOrderForm({ ...orderForm, confirmLiveExecution: e.target.checked })}
              />
              I confirm real/testnet order submission to my broker account
            </label>

            <button
              type="button"
              className="btn-sm"
              disabled={Boolean(orderBusy)}
              onClick={() => handleBrokerOrder("BUY", true)}
            >
              {orderBusy === "BUY-dry" ? "Validating..." : "Dry-Run Validate Buy"}
            </button>

            <button
              type="button"
              className="btn-buy"
              disabled={Boolean(orderBusy) || activeOrderBroker?.killSwitch}
              onClick={() => handleBrokerOrder("BUY", false)}
            >
              {orderBusy === "BUY-live" ? "Submitting..." : `Execute ${orderForm.symbol} Buy`}
            </button>

            <button
              type="button"
              className="btn-sell"
              disabled={Boolean(orderBusy) || activeOrderBroker?.killSwitch}
              onClick={() => handleBrokerOrder("SELL", false)}
            >
              {orderBusy === "SELL-live" ? "Submitting..." : `Execute ${orderForm.symbol} Sell`}
            </button>
          </div>

          {orderMsg && <p className="success-text">{orderMsg}</p>}
          {orderErr && <p className="error-text">{orderErr}</p>}
        </section>
      )}

      {/* 3. Permanent Real/Testnet Order Audit Log */}
      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="label">Permanent Audit Trail</p>
            <h2>Live &amp; Testnet Broker Order Log ({orderLogs.length})</h2>
          </div>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Time</th>
                <th>Broker</th>
                <th>Mode</th>
                <th>Side</th>
                <th>Symbol</th>
                <th>Qty</th>
                <th>Status</th>
                <th>Order ID / Error</th>
              </tr>
            </thead>
            <tbody>
              {orderLogs.map((log) => (
                <tr key={log.id}>
                  <td>{formatRegionTime(log.createdAt)}</td>
                  <td>{log.exchangeAccount?.exchangeName || log.brokerType}</td>
                  <td><span className="role-badge">{log.mode}</span></td>
                  <td>
                    <span className={`rating-badge ${log.side === "BUY" ? "buy" : "sell"}`}>
                      {log.side}
                    </span>
                  </td>
                  <td><strong>{log.symbol}</strong></td>
                  <td>{Number(log.quantity)}</td>
                  <td>{log.status}</td>
                  <td className="cell-wrap">{log.externalOrderId || log.errorMessage || "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!orderLogs.length && (
            <p className="empty" style={{ marginTop: 10 }}>
              No real or testnet broker orders submitted yet.
            </p>
          )}
        </div>
      </section>

      {/* 4. Virtual Paper Trades Table */}
      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="label">Practice Trading (Virtual Money)</p>
            <h2>Your Paper Trades ({trades.length})</h2>
          </div>
          {account && (
            <span className="role-badge">
              Virtual Balance: ${Number(account.balance).toFixed(2)}
              {region.currency !== "USD" ? ` (≈ ${formatLocalMoney(account.balance, 0)})` : ""}
            </span>
          )}
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Direction</th>
                <th>Market</th>
                <th>Status</th>
                <th>Entry Price</th>
                <th>Profit / Loss</th>
              </tr>
            </thead>
            <tbody>
              {trades.map((trade) => (
                <tr key={trade.id}>
                  <td>
                    <span className={`rating-badge ${trade.type === "BUY" ? "buy" : "sell"}`}>
                      {trade.type}
                    </span>
                  </td>
                  <td><strong>{trade.symbol?.name || "BTCUSDT"}</strong></td>
                  <td>{trade.status}</td>
                  <td>${Number(trade.entryPrice).toFixed(2)}</td>
                  <td
                    className={
                      trade.profitLoss !== null
                        ? Number(trade.profitLoss) >= 0
                          ? "up-text"
                          : "down-text"
                        : ""
                    }
                  >
                    {trade.profitLoss !== null ? `$${Number(trade.profitLoss).toFixed(2)}` : "-"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!trades.length && (
            <p className="empty" style={{ marginTop: 10 }}>
              No practice trades yet — open a virtual trade from the Dashboard anytime.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}

export default PaperTrading;
