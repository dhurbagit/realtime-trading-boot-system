import { useEffect, useState } from "react";
import { getPaperAccount, getPaperTrades } from "../api/paperTradeApi";
import socket from "../sockets/socket";

function PaperTradePanel({ latestSignal, livePrice, onLog }) {
  const [quantity, setQuantity] = useState(0.001);
  const [trades, setTrades] = useState([]);
  const [account, setAccount] = useState(null);
  const [loading, setLoading] = useState(false);

  async function refreshTrades() {
    try {
      const data = await getPaperTrades();
      setTrades(data);
      setAccount(await getPaperAccount());
    } catch (error) {
      onLog(`Paper trades unavailable: ${error.message}`);
    }
  }

  useEffect(() => {
    refreshTrades();
  }, []);

  useEffect(() => {
    function onPaperTradeUpdate(trade) {
      setTrades((current) => {
        const existingTrade = current.find((item) => item.id === trade.id);
        if (existingTrade) {
          return current.map((item) => (item.id === trade.id ? trade : item));
        }
        return [trade, ...current];
      });
    }

    socket.on("paperTrade:update", onPaperTradeUpdate);

    return () => {
      socket.off("paperTrade:update", onPaperTradeUpdate);
    };
  }, []);

  async function handleOpenTrade() {
    if (!latestSignal || latestSignal.type === "HOLD") return;
    setLoading(true);
    socket.emit("paperTrade:open", { signalId: latestSignal.id, quantity: Number(quantity) });
    onLog(`Requested demo trade from signal #${latestSignal.id}`);
    setLoading(false);
  }

  async function handleCloseTrade(tradeId) {
    if (!livePrice) return;
    setLoading(true);
    socket.emit("paperTrade:close", { tradeId, exitPrice: livePrice });
    onLog(`Requested close for paper trade #${tradeId}`);
    setLoading(false);
  }

  const canOpen = latestSignal && latestSignal.type !== "HOLD";

  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <p className="label">Paper Trading</p>
          <h2>Demo Trades Only</h2>
        </div>
      </div>
      {account && (
        <div className="account-strip">
          <span>Balance <strong>{Number(account.balance).toFixed(2)} USDT</strong></span>
          <span>Equity <strong>{Number(account.equity).toFixed(2)}</strong></span>
          <span>Wins <strong>{account.winCount}</strong></span>
          <span>Losses <strong>{account.lossCount}</strong></span>
        </div>
      )}
      <div className="trade-controls">
        <label>
          Quantity
          <input value={quantity} min="0.0001" step="0.0001" type="number" onChange={(event) => setQuantity(event.target.value)} />
        </label>
        <button disabled={!canOpen || loading} onClick={handleOpenTrade} type="button">
          Open Demo Trade
        </button>
      </div>
      <div className="trade-list">
        {trades.slice(0, 5).map((trade) => (
          <article key={trade.id} className="trade-row">
            <div>
              <strong>{trade.type} #{trade.id}</strong>
              <span>{trade.status} at {Number(trade.entryPrice).toFixed(2)}</span>
            </div>
            {trade.status === "OPEN" && (
              <button disabled={loading || !livePrice} onClick={() => handleCloseTrade(trade.id)} type="button">
                Close
              </button>
            )}
          </article>
        ))}
        {!trades.length && <p className="empty">No paper trades yet.</p>}
      </div>
    </section>
  );
}

export default PaperTradePanel;
