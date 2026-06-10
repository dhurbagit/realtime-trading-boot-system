import { useEffect, useState } from "react";
import { getSignals } from "../api/signalApi";

function Signals() {
  const [signals, setSignals] = useState([]);

  useEffect(() => {
    getSignals().then(setSignals).catch(() => setSignals([]));
  }, []);

  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <p className="label">Signals</p>
          <h2>Latest Stored Signals</h2>
        </div>
      </div>
      <div className="table-list">
        {signals.map((signal) => (
          <article key={signal.id} className="table-row">
            <strong>{signal.type}</strong>
            <span>{signal.symbol?.name || "BTCUSDT"}</span>
            <span>{Number(signal.entryPrice).toFixed(2)}</span>
            <span>{signal.reason}</span>
          </article>
        ))}
        {!signals.length && <p className="empty">No stored signals yet.</p>}
      </div>
    </section>
  );
}

export default Signals;
