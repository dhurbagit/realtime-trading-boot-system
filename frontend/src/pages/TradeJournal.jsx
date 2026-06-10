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
          <p className="label">Trade Journal</p>
          <h2>Paper Trade History</h2>
        </div>
      </div>
      <div className="wide-table">
        {trades.map((trade) => (
          <article key={trade.id} className="journal-row">
            <strong>{trade.symbol?.name}</strong>
            <span>{trade.type}</span>
            <span>Entry {Number(trade.entryPrice).toFixed(2)}</span>
            <span>Exit {trade.exitPrice ? Number(trade.exitPrice).toFixed(2) : "-"}</span>
            <span>SL {trade.stopLoss ? Number(trade.stopLoss).toFixed(2) : "-"}</span>
            <span>TP {trade.takeProfit ? Number(trade.takeProfit).toFixed(2) : "-"}</span>
            <span>P/L {trade.profitLoss ? Number(trade.profitLoss).toFixed(2) : "-"}</span>
            <span>{trade.status}</span>
            <span>{trade.reason || trade.signal?.reason || "-"}</span>
          </article>
        ))}
        {!trades.length && <p className="empty">No journal records yet.</p>}
      </div>
    </section>
  );
}

export default TradeJournal;
