import { useEffect, useState } from "react";
import { closePaperTrade, getPaperAccount, getPaperTrades, openPaperTrade } from "../api/paperTradeApi";
import { useBotAlerts } from "../context/BotAlertContext.jsx";
import { useRegion } from "../context/RegionContext.jsx";
import socket from "../sockets/socket";
import { playSystemAlertSound, unlockAlertAudio } from "../utils/alertSound";

function PaperTradePanel({ symbol = "BTCUSDT", latestSignal, livePrice, onLog }) {
  const { region, formatLocalMoney } = useRegion();
  const botAlerts = useBotAlerts();
  const [quantity, setQuantity] = useState(0.01);
  const [trades, setTrades] = useState([]);
  const [account, setAccount] = useState(null);
  const [submitting, setSubmitting] = useState(null);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  async function refreshTrades() {
    try {
      const [data, acc] = await Promise.all([getPaperTrades(), getPaperAccount()]);
      setTrades(data);
      setAccount(acc);
    } catch (err) {
      onLog(`Could not load practice trades: ${err.message}`);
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
      getPaperAccount().then(setAccount).catch(() => null);
    }

    socket.on("paperTrade:update", onPaperTradeUpdate);

    return () => {
      socket.off("paperTrade:update", onPaperTradeUpdate);
    };
  }, []);

  const signalSymbol = latestSignal?.symbol?.name || latestSignal?.symbol;
  const signalMatchesSymbol = latestSignal && (!signalSymbol || signalSymbol === symbol);
  const recommendedSide =
    signalMatchesSymbol && ["BUY", "SELL"].includes(latestSignal?.type) ? latestSignal.type : null;

  async function handleQuickTrade(side) {
    unlockAlertAudio();
    setSubmitting(side);
    setFeedback("");
    setError("");
    try {
      const useSignal = recommendedSide === side && latestSignal?.id;
      const trade = await openPaperTrade(
        useSignal
          ? { signalId: latestSignal.id, quantity: Number(quantity) }
          : {
              symbol,
              type: side,
              quantity: Number(quantity),
              entryPrice: livePrice || undefined,
              reason: `Quick ${side} trade from Dashboard (${symbol})`
            }
      );
      if (botAlerts?.soundEnabled !== false) {
        playSystemAlertSound({ force: true });
      }
      setFeedback(`Opened ${side} ${symbol} (#${trade.id}) at $${Number(trade.entryPrice).toFixed(2)}`);
      onLog(`Practice ${side} trade opened for ${symbol} at $${Number(trade.entryPrice).toFixed(2)}`);
      refreshTrades();
    } catch (err) {
      setError(err.response?.data?.message || "Could not open practice trade.");
    } finally {
      setSubmitting(null);
    }
  }

  async function handleCloseTrade(trade) {
    unlockAlertAudio();
    const exitPrice =
      trade.symbol?.name === symbol && livePrice ? Number(livePrice) : Number(trade.entryPrice);
    setSubmitting(`close-${trade.id}`);
    setFeedback("");
    setError("");
    try {
      const closed = await closePaperTrade({ tradeId: trade.id, exitPrice, reason: "Manual close" });
      if (botAlerts?.soundEnabled !== false) {
        playSystemAlertSound({ force: true });
      }
      const pnl = Number(closed.profitLoss || 0);
      setFeedback(`Closed #${closed.id} · P/L ${pnl >= 0 ? "+" : ""}$${pnl.toFixed(2)}`);
      onLog(`Closed practice trade #${closed.id} (P/L $${pnl.toFixed(2)})`);
      refreshTrades();
    } catch (err) {
      setError(err.response?.data?.message || "Could not close trade.");
    } finally {
      setSubmitting(null);
    }
  }

  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <p className="label">Practice Account (Virtual Money)</p>
          <h2>Quick Buy &amp; Sell · {symbol}</h2>
        </div>
      </div>

      {account && (
        <div className="account-strip">
          <span>
            Virtual Balance
            <strong>${Number(account.balance).toFixed(2)}</strong>
            {region.currency !== "USD" && <small>≈ {formatLocalMoney(account.balance, 0)}</small>}
          </span>
          <span>
            Account Equity
            <strong>${Number(account.equity).toFixed(2)}</strong>
          </span>
          <span>
            Winning Trades
            <strong className="up-text">{account.winCount}</strong>
          </span>
          <span>
            Losing Trades
            <strong className="down-text">{account.lossCount}</strong>
          </span>
        </div>
      )}

      <div className="quick-trade-box">
        <label className="quick-qty-label">
          <span>Trade Quantity ({symbol.replace("USDT", "")})</span>
          <input
            value={quantity}
            min="0.0001"
            step="0.001"
            type="number"
            onChange={(event) => setQuantity(event.target.value)}
          />
        </label>

        <div className="buy-sell-grid">
          <button
            type="button"
            className={recommendedSide === "BUY" ? "btn-buy" : "btn-buy-outline"}
            disabled={Boolean(submitting)}
            onClick={() => handleQuickTrade("BUY")}
          >
            {submitting === "BUY"
              ? "Buying..."
              : recommendedSide === "BUY"
              ? `★ Buy ${symbol}`
              : `Buy ${symbol}`}
          </button>

          <button
            type="button"
            className={recommendedSide === "SELL" ? "btn-sell" : "btn-sell-outline"}
            disabled={Boolean(submitting)}
            onClick={() => handleQuickTrade("SELL")}
          >
            {submitting === "SELL"
              ? "Selling..."
              : recommendedSide === "SELL"
              ? `★ Sell ${symbol}`
              : `Sell ${symbol}`}
          </button>
        </div>
      </div>

      {feedback && <p className="success-text">{feedback}</p>}
      {error && <p className="error-text">{error}</p>}

      <div className="trade-list" style={{ marginTop: 10 }}>
        {trades.slice(0, 6).map((trade) => {
          const isOpen = trade.status === "OPEN";
          const canShowLivePnl = isOpen && livePrice && trade.symbol?.name === symbol;
          const livePnl = canShowLivePnl
            ? trade.type === "BUY"
              ? (Number(livePrice) - Number(trade.entryPrice)) * Number(trade.quantity)
              : (Number(trade.entryPrice) - Number(livePrice)) * Number(trade.quantity)
            : null;

          return (
            <article key={trade.id} className="trade-row">
              <div>
                <strong>
                  <span className={trade.type === "BUY" ? "up-text" : "down-text"}>{trade.type}</span>{" "}
                  {trade.symbol?.name || symbol} (#{trade.id})
                </strong>
                <span>
                  {trade.status} · Entry ${Number(trade.entryPrice).toFixed(2)} · Qty {Number(trade.quantity)}
                  {livePnl !== null && (
                    <strong className={livePnl >= 0 ? " up-text" : " down-text"}>
                      {" "}· Live {livePnl >= 0 ? "+" : ""}${livePnl.toFixed(2)}
                    </strong>
                  )}
                  {!isOpen && trade.profitLoss !== null && (
                    <strong className={Number(trade.profitLoss) >= 0 ? " up-text" : " down-text"}>
                      {" "}· P/L {Number(trade.profitLoss) >= 0 ? "+" : ""}${Number(trade.profitLoss).toFixed(2)}
                    </strong>
                  )}
                </span>
              </div>
              {isOpen && (
                <button
                  className="btn-sm btn-danger"
                  disabled={submitting === `close-${trade.id}`}
                  onClick={() => handleCloseTrade(trade)}
                  type="button"
                >
                  {submitting === `close-${trade.id}` ? "Closing..." : "Close"}
                </button>
              )}
            </article>
          );
        })}
        {!trades.length && (
          <p className="empty">No practice trades yet — click Buy or Sell above to start practicing!</p>
        )}
      </div>
    </section>
  );
}

export default PaperTradePanel;
