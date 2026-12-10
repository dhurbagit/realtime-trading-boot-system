import { useEffect, useState } from "react";
import {
  getAdminOverview,
  getAdminPaperTrades,
  getAdminUsers,
  updateAdminUserRole
} from "../api/adminApi";

const ASSIGNABLE_ROLES = [
  { role: "VIEWER", label: "Level 0 - VIEWER" },
  { role: "TRADER", label: "Level 1 - TRADER" },
  { role: "PRO_TRADER", label: "Level 2 - PRO_TRADER" },
  { role: "MODERATOR", label: "Level 3 - MODERATOR" },
  { role: "ADMIN", label: "Level 4 - ADMIN" },
  { role: "SUPER_ADMIN", label: "Level 5 - SUPER_ADMIN" }
];

function Admin({ user }) {
  const [overview, setOverview] = useState(null);
  const [users, setUsers] = useState([]);
  const [trades, setTrades] = useState([]);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  const canManageRoles = (user?.level ?? 0) >= 4;
  const isSuperAdmin = (user?.level ?? 0) >= 5;

  async function loadAdminData() {
    setErrorMessage("");
    try {
      const [overviewData, usersData, tradesData] = await Promise.all([
        getAdminOverview(),
        getAdminUsers(),
        getAdminPaperTrades()
      ]);
      setOverview(overviewData);
      setUsers(usersData);
      setTrades(tradesData);
    } catch (err) {
      setErrorMessage(err.response?.data?.message || err.message);
    }
  }

  useEffect(() => {
    loadAdminData();
  }, []);

  async function handleRoleChange(targetUserId, nextRole) {
    setStatusMessage("");
    setErrorMessage("");
    try {
      const updated = await updateAdminUserRole(targetUserId, nextRole);
      setStatusMessage(`Updated ${updated.email} to ${updated.role} (Level ${updated.level})`);
      await loadAdminData();
    } catch (err) {
      setErrorMessage(err.response?.data?.message || err.message);
    }
  }

  const counts = overview?.counts || {};

  return (
    <div className="admin-stack">
      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="label">Administration</p>
            <h2>Platform Overview &amp; Access Levels</h2>
          </div>
          <span className="role-badge">
            {user?.role} · Level {user?.level}
          </span>
        </div>

        {errorMessage && <p className="error-text">{errorMessage}</p>}
        {statusMessage && <p className="reason">{statusMessage}</p>}

        <div className="analytics-grid">
          <div className="metric-card"><span>Total Users</span><strong>{counts.users ?? "-"}</strong></div>
          <div className="metric-card"><span>Active Symbols</span><strong>{counts.symbols ?? "-"}</strong></div>
          <div className="metric-card"><span>Stored Candles</span><strong>{counts.candles ?? "-"}</strong></div>
          <div className="metric-card"><span>Signals</span><strong>{counts.signals ?? "-"}</strong></div>
          <div className="metric-card"><span>Paper Trades</span><strong>{counts.paperTrades ?? "-"}</strong></div>
          <div className="metric-card"><span>Open Trades</span><strong>{counts.openTrades ?? "-"}</strong></div>
          <div className="metric-card"><span>Bot Settings</span><strong>{counts.botSettings ?? "-"}</strong></div>
          <div className="metric-card"><span>AI Logs</span><strong>{counts.aiAnalysisLogs ?? "-"}</strong></div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="label">Access Control</p>
            <h2>Role &amp; Level Matrix (Levels 0–5)</h2>
          </div>
        </div>
        <div className="table-list">
          {(overview?.roles || []).map((item) => (
            <article key={item.role} className="admin-role-row">
              <strong>Level {item.level}</strong>
              <span className="role-badge">{item.role}</span>
              <span>Balance: ${Number(item.startingBalance).toLocaleString()}</span>
              <span>Max Trades: {item.maxOpenTrades}</span>
              <span>{item.description}</span>
            </article>
          ))}
        </div>
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="label">Users</p>
            <h2>Registered Accounts ({users.length})</h2>
          </div>
        </div>
        <div className="wide-table">
          {users.map((item) => {
            const account = item.paperAccounts?.[0];
            const lockedForActor = !canManageRoles || (!isSuperAdmin && item.level >= 5);
            return (
              <article key={item.id} className="admin-user-row">
                <strong>{item.name}</strong>
                <span>{item.email}</span>
                <span className="role-badge">
                  {item.role} (L{item.level})
                </span>
                <span>Balance: ${account ? Number(account.balance).toFixed(2) : "0.00"}</span>
                <span>Trades: {item._count?.paperTrades ?? 0}</span>
                <div>
                  {canManageRoles ? (
                    <select
                      aria-label={`Role for ${item.email}`}
                      value={item.role === "USER" ? "TRADER" : item.role}
                      disabled={lockedForActor}
                      onChange={(event) => handleRoleChange(item.id, event.target.value)}
                    >
                      {ASSIGNABLE_ROLES.map((opt) => (
                        <option
                          key={opt.role}
                          value={opt.role}
                          disabled={!isSuperAdmin && opt.role === "SUPER_ADMIN"}
                        >
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span>Read-only (L3)</span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="label">Oversight</p>
            <h2>Platform Paper Trades ({trades.length})</h2>
          </div>
        </div>
        <div className="wide-table">
          {trades.map((trade) => (
            <article key={trade.id} className="admin-trade-row">
              <strong>{trade.type}</strong>
              <span>{trade.symbol?.name || "BTCUSDT"}</span>
              <span>{trade.user ? `${trade.user.email} (L${trade.user.level})` : "Guest"}</span>
              <span>{trade.status}</span>
              <span>Entry {Number(trade.entryPrice).toFixed(2)}</span>
              <span>P/L {trade.profitLoss !== null ? Number(trade.profitLoss).toFixed(2) : "-"}</span>
            </article>
          ))}
          {!trades.length && <p className="empty">No paper trades recorded yet.</p>}
        </div>
      </section>
    </div>
  );
}

export default Admin;
