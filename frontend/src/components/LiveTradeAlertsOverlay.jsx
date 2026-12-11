import { useState } from "react";
import { closePaperTrade, openPaperTrade } from "../api/paperTradeApi";
import { useBotAlerts } from "../context/BotAlertContext.jsx";
import { playSystemAlertSound, unlockAlertAudio } from "../utils/alertSound";

function LiveTradeAlertsOverlay() {
  const ctx = useBotAlerts();
  const [busyId, setBusyId] = useState(null);
  const [statusById, setStatusById] = useState({});

  if (!ctx || !ctx.toasts.length) return null;

  async function handleQuickAction(alert) {
    unlockAlertAudio();
    setBusyId(alert.id);
    try {
      if (alert.action === "BUY" || alert.action === "SELL") {
        const trade = await openPaperTrade({
          symbol: alert.symbol,
          type: alert.action,
          quantity: 0.01,
          entryPrice: alert.price,
          stopLoss: alert.stopLoss,
          takeProfit: alert.takeProfit,
          reason: `Real-time ${alert.action} Bot Alert (${(alert.matchedRules || []).join(", ")})`
        });
        if (ctx.soundEnabled !== false) playSystemAlertSound({ force: true });
        setStatusById((prev) => ({
          ...prev,
          [alert.id]: `Opened ${alert.action} #${trade.id} at $${Number(trade.entryPrice).toFixed(2)}`
        }));
      } else if (alert.action === "EXIT" && alert.tradeId && !alert.autoClosed) {
        const closed = await closePaperTrade({
          tradeId: alert.tradeId,
          exitPrice: alert.price,
          reason: alert.matchedRules?.[0] || "Closed from Exit Alert"
        });
        if (ctx.soundEnabled !== false) playSystemAlertSound({ force: true });
        const pnl = Number(closed.profitLoss || 0);
        setStatusById((prev) => ({
          ...prev,
          [alert.id]: `Closed #${closed.id} · P/L ${pnl >= 0 ? "+" : ""}$${pnl.toFixed(2)}`
        }));
      }
    } catch (err) {
      setStatusById((prev) => ({
        ...prev,
        [alert.id]: err.response?.data?.message || "Action failed"
      }));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="alert-toast-stack" role="region" aria-label="Live trading alerts">
      {ctx.toasts.map((alert) => {
        const isBuy = alert.action === "BUY";
        const isSell = alert.action === "SELL";
        const isExit = alert.action === "EXIT";
        const isWarning = alert.action === "WARNING";

        const toastClass = isBuy
          ? "toast-buy"
          : isSell || isWarning
          ? "toast-sell"
          : "toast-exit";
        const badgeClass = isBuy ? "buy" : isSell || isWarning ? "sell" : "neutral";
        const badgeLabel = isBuy
          ? "BUY ALERT"
          : isSell
          ? "SELL ALERT"
          : isExit
          ? "EXIT ALERT"
          : isWarning
          ? "WARNING"
          : "ALERT";

        return (
          <article key={alert.id} className={`alert-toast ${toastClass}`}>
            <div className="alert-toast-header">
              <div className="chart-heading-row">
                <span className={`rating-badge ${badgeClass}`}>{badgeLabel}</span>
                {alert.symbol && <strong>{alert.symbol}</strong>}
                {alert.price ? <span>${Number(alert.price).toFixed(2)}</span> : null}
              </div>
              <button
                type="button"
                className="toast-close-btn"
                aria-label="Dismiss alert"
                onClick={() => ctx.dismissToast(alert.id)}
              >
                ×
              </button>
            </div>

            <p className="alert-toast-msg">{alert.message}</p>

            {alert.matchedRules?.length > 0 && (
              <div className="alert-rule-chips">
                {alert.matchedRules.map((rule) => (
                  <span key={rule} className="alert-rule-chip">
                    {rule}
                  </span>
                ))}
              </div>
            )}

            <div className="alert-toast-actions">
              {(isBuy || isSell) && alert.symbol && (
                <button
                  type="button"
                  className={`btn-sm ${isBuy ? "btn-buy" : "btn-sell"}`}
                  disabled={busyId === alert.id}
                  onClick={() => handleQuickAction(alert)}
                >
                  {busyId === alert.id ? "Placing..." : `${isBuy ? "Buy" : "Sell"} ${alert.symbol} Now`}
                </button>
              )}

              {isExit && alert.tradeId && !alert.autoClosed && (
                <button
                  type="button"
                  className="btn-sm btn-danger"
                  disabled={busyId === alert.id}
                  onClick={() => handleQuickAction(alert)}
                >
                  {busyId === alert.id ? "Closing..." : `Close Trade #${alert.tradeId}`}
                </button>
              )}

              {isExit && alert.autoClosed && (
                <span className="chat-model-tag">Auto-Closed Safely</span>
              )}

              <button type="button" className="btn-sm" onClick={() => ctx.dismissToast(alert.id)}>
                Dismiss
              </button>
            </div>

            <div className="alert-toast-toggle-row">
              {(isBuy || isSell || isExit) && (
                <button
                  type="button"
                  className="btn-sm"
                  onClick={() => {
                    ctx.toggleAlertType(alert.action);
                    ctx.dismissToast(alert.id);
                  }}
                >
                  {isBuy
                    ? ctx.buyAlertsEnabled
                      ? "Disable Buy Alerts"
                      : "Enable Buy Alerts"
                    : isSell
                    ? ctx.sellAlertsEnabled
                      ? "Disable Sell Alerts"
                      : "Enable Sell Alerts"
                    : ctx.exitAlertsEnabled
                    ? "Disable Exit Alerts"
                    : "Enable Exit Alerts"}
                </button>
              )}
              <button
                type="button"
                className="btn-sm btn-danger"
                onClick={() => ctx.setAlertChannelFlag("enabled", !ctx.alertsEnabled)}
              >
                {ctx.alertsEnabled ? "Disable All Alerts" : "Enable All Alerts"}
              </button>
            </div>

            {statusById[alert.id] && <p className="alert-toast-feedback">{statusById[alert.id]}</p>}
          </article>
        );
      })}
    </div>
  );
}

export default LiveTradeAlertsOverlay;
