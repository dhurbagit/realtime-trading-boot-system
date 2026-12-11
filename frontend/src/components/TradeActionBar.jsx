import { useState } from "react";
import { openPaperTrade } from "../api/paperTradeApi";
import { useBotAlerts } from "../context/BotAlertContext.jsx";
import { playSystemAlertSound, unlockAlertAudio } from "../utils/alertSound";

function TradeActionBar({ action, onTradeExecuted }) {
  const botAlerts = useBotAlerts();
  const [quantity, setQuantity] = useState(action?.suggestedQuantity || 0.01);
  const [submittingSide, setSubmittingSide] = useState(null);
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");

  if (!action || !action.symbol) return null;

  const rec = String(action.recommendation || "HOLD").toUpperCase();
  const isBuyRec = rec === "BUY";
  const isSellRec = rec === "SELL";

  async function handleExecute(side) {
    unlockAlertAudio();
    setSubmittingSide(side);
    setConfirmation("");
    setError("");
    try {
      const entry = Number(action.entryPrice || 0);
      const isMatchingSide = side === rec;
      const sl = isMatchingSide
        ? action.stopLoss
        : entry
        ? Number((side === "BUY" ? entry * 0.99 : entry * 1.01).toFixed(4))
        : null;
      const tp = isMatchingSide
        ? action.takeProfit
        : entry
        ? Number((side === "BUY" ? entry * 1.02 : entry * 0.98).toFixed(4))
        : null;

      const trade = await openPaperTrade({
        symbol: action.symbol,
        type: side,
        quantity: Number(quantity) || 0.01,
        entryPrice: entry || undefined,
        stopLoss: sl || undefined,
        takeProfit: tp || undefined,
        reason: `AI Copilot ${side} trade (${action.symbol} ${action.interval || "1m"})`
      });

      if (botAlerts?.soundEnabled !== false) {
        playSystemAlertSound({ force: true });
      }

      setConfirmation(
        `Practice ${side} opened for ${action.symbol} (#${trade.id}) at $${Number(trade.entryPrice).toFixed(2)} · SL $${Number(trade.stopLoss).toFixed(2)} · TP $${Number(trade.takeProfit).toFixed(2)}`
      );
      if (onTradeExecuted) onTradeExecuted(trade);
    } catch (err) {
      setError(err.response?.data?.message || "Could not place practice trade.");
    } finally {
      setSubmittingSide(null);
    }
  }

  return (
    <div className={`trade-action-bar rec-${rec.toLowerCase()}`}>
      <div className="trade-action-top">
        <span className={`rating-badge ${isBuyRec ? "buy" : isSellRec ? "sell" : "neutral"}`}>
          {isBuyRec
            ? `AI Suggests: BUY ${action.symbol}`
            : isSellRec
            ? `AI Suggests: SELL ${action.symbol}`
            : `AI Suggests: HOLD / WAIT (${action.symbol})`}
        </span>
        {action.entryPrice && (
          <span className="trade-action-levels">
            Price <strong>${Number(action.entryPrice).toFixed(2)}</strong>
            {action.stopLoss && (
              <>
                {" "}· SL <strong className="down-text">${Number(action.stopLoss).toFixed(2)}</strong>
              </>
            )}
            {action.takeProfit && (
              <>
                {" "}· TP <strong className="up-text">${Number(action.takeProfit).toFixed(2)}</strong>
              </>
            )}
          </span>
        )}
      </div>

      <div className="trade-action-controls">
        <label className="trade-action-qty">
          <span>Qty</span>
          <input
            type="number"
            min="0.0001"
            step="0.001"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
          />
        </label>

        {isBuyRec && (
          <>
            <button
              type="button"
              className="btn-buy"
              disabled={Boolean(submittingSide)}
              onClick={() => handleExecute("BUY")}
            >
              {submittingSide === "BUY" ? "Buying..." : `Buy ${action.symbol} Now`}
            </button>
            <button
              type="button"
              className="btn-sell-outline btn-sm"
              disabled={Boolean(submittingSide)}
              onClick={() => handleExecute("SELL")}
            >
              {submittingSide === "SELL" ? "Selling..." : `Sell ${action.symbol}`}
            </button>
          </>
        )}

        {isSellRec && (
          <>
            <button
              type="button"
              className="btn-sell"
              disabled={Boolean(submittingSide)}
              onClick={() => handleExecute("SELL")}
            >
              {submittingSide === "SELL" ? "Selling..." : `Sell ${action.symbol} Now`}
            </button>
            <button
              type="button"
              className="btn-buy-outline btn-sm"
              disabled={Boolean(submittingSide)}
              onClick={() => handleExecute("BUY")}
            >
              {submittingSide === "BUY" ? "Buying..." : `Buy ${action.symbol}`}
            </button>
          </>
        )}

        {!isBuyRec && !isSellRec && (
          <>
            <button
              type="button"
              className="btn-buy-outline"
              disabled={Boolean(submittingSide)}
              onClick={() => handleExecute("BUY")}
            >
              {submittingSide === "BUY" ? "Buying..." : `Buy ${action.symbol}`}
            </button>
            <button
              type="button"
              className="btn-sell-outline"
              disabled={Boolean(submittingSide)}
              onClick={() => handleExecute("SELL")}
            >
              {submittingSide === "SELL" ? "Selling..." : `Sell ${action.symbol}`}
            </button>
          </>
        )}
      </div>

      {confirmation && <p className="success-text">{confirmation}</p>}
      {error && <p className="error-text">{error}</p>}
    </div>
  );
}

export default TradeActionBar;
