import { useEffect, useState } from "react";
import { getPaperTrades } from "../api/paperTradeApi";

function PaperTrading() {
  const [trades, setTrades] = useState([]);

  useEffect(() => {
    getPaperTrades().then(setTrades).catch(() => setTrades([]));
  }, []);

  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <p className="label">Paper Trading</p>
          <h2>Stored Demo Trades</h2>
        </div>
      </div>
      <div className="table-list">
        {trades.map((trade) => (
          <article key={trade.id} className="table-row">
            <strong>{trade.type}</strong>
            <span>{trade.symbol?.name || "BTCUSDT"}</span>
            <span>{trade.status}</span>
            <span>Entry {Number(trade.entryPrice).toFixed(2)}</span>
            <span>P/L {trade.profitLoss ? Number(trade.profitLoss).toFixed(4) : "-"}</span>
          </article>
        ))}
        {!trades.length && <p className="empty">No paper trades stored yet.</p>}
      </div>
    </section>
  );
}

export default PaperTrading;
