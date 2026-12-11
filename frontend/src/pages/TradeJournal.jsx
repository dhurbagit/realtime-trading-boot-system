import { useEffect, useState } from "react";
import { getTradeJournal } from "../api/paperTradeApi";

function TradeJournal() {
  const [trades, setTrades] = useState([]);

  useEffect(() => {
    getTradeJournal().then(setTrades).catch(() => setTrades([]));
  }, []);

  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <p className="label">Trade Log</p>
          <h2>Practice Trade History ({trades.length})</h2>
        </div>
      </div>
      <p className="helper-text">
        Every practice trade you open or close is logged here with entry, stop loss, take profit, and final profit or loss.
      </p>

      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Market</th>
              <th>Side</th>
              <th>Entry</th>
              <th>Exit</th>
              <th>Stop Loss</th>
              <th>Take Profit</th>
              <th>Profit / Loss</th>
              <th>Status</th>
              <th>Notes</th>
            </tr>
          </thead>
          <tbody>
            {trades.map((trade) => (
              <tr key={trade.id}>
                <td><strong>{trade.symbol?.name}</strong></td>
                <td>
                  <span className={`rating-badge ${trade.type === "BUY" ? "buy" : "sell"}`}>
                    {trade.type}
                  </span>
                </td>
                <td>${Number(trade.entryPrice).toFixed(2)}</td>
                <td>{trade.exitPrice ? `$${Number(trade.exitPrice).toFixed(2)}` : "-"}</td>
                <td className="down-text">{trade.stopLoss ? `$${Number(trade.stopLoss).toFixed(2)}` : "-"}</td>
                <td className="up-text">{trade.takeProfit ? `$${Number(trade.takeProfit).toFixed(2)}` : "-"}</td>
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
                <td>{trade.status}</td>
                <td className="cell-wrap">{trade.reason || trade.signal?.reason || "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!trades.length && (
          <p className="empty" style={{ marginTop: 12 }}>
            Your trade history is empty. Open a practice trade from the Dashboard to start tracking your results.
          </p>
        )}
      </div>
    </section>
  );
}

export default TradeJournal;
