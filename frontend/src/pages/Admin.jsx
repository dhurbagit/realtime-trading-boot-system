import { useEffect, useState } from "react";
import {
  getAdminOverview,
  getAdminPaperTrades,
  getAdminUsers,
  updateAdminUserRole
} from "../api/adminApi";

const ASSIGNABLE_ROLES = [
  { role: "VIEWER", label: "Level 0 · Viewer (Read-Only)" },
  { role: "TRADER", label: "Level 1 · Trader" },
  { role: "PRO_TRADER", label: "Level 2 · Pro Trader" },
  { role: "MODERATOR", label: "Level 3 · Moderator" },
  { role: "ADMIN", label: "Level 4 · Admin" },
  { role: "SUPER_ADMIN", label: "Level 5 · Super Admin" }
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
      setErrorMessage(err.response?.data?.message || "Could not load admin dashboard.");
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
      setStatusMessage(`Updated ${updated.email} to ${updated.role} (Level ${updated.level}).`);
      await loadAdminData();
    } catch (err) {
      setErrorMessage(err.response?.data?.message || "Could not update user role.");
    }
  }

  const counts = overview?.counts || {};

  return (
    <div className="page-stack">
      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="label">Administration</p>
            <h2>Platform Overview</h2>
          </div>
          <span className="role-badge">
            {user?.role} · Level {user?.level}
          </span>
        </div>

        {errorMessage && <p className="error-text">{errorMessage}</p>}
        {statusMessage && <p className="success-text">{statusMessage}</p>}

        <div className="analytics-grid">
          <div className="metric-card"><span>Users</span><strong>{counts.users ?? "-"}</strong></div>
          <div className="metric-card"><span>Tracked Coins</span><strong>{counts.symbols ?? "-"}</strong></div>
          <div className="metric-card"><span>Saved Candles</span><strong>{counts.candles?.toLocaleString() ?? "-"}</strong></div>
          <div className="metric-card"><span>Signals Generated</span><strong>{counts.signals ?? "-"}</strong></div>
          <div className="metric-card"><span>Practice Trades</span><strong>{counts.paperTrades ?? "-"}</strong></div>
          <div className="metric-card"><span>Open Trades</span><strong>{counts.openTrades ?? "-"}</strong></div>
          <div className="metric-card"><span>Bot Profiles</span><strong>{counts.botSettings ?? "-"}</strong></div>
          <div className="metric-card"><span>AI Analyses</span><strong>{counts.aiAnalysisLogs ?? "-"}</strong></div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="label">Access Levels</p>
            <h2>User Roles &amp; Permissions (Levels 0–5)</h2>
          </div>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Level</th>
                <th>Role</th>
                <th>Starting Balance</th>
                <th>Max Open Trades</th>
                <th>Permissions Summary</th>
              </tr>
            </thead>
            <tbody>
              {(overview?.roles || []).map((item) => (
                <tr key={item.role}>
                  <td><strong>Level {item.level}</strong></td>
                  <td><span className="role-badge">{item.role}</span></td>
                  <td>${Number(item.startingBalance).toLocaleString()}</td>
                  <td>{item.maxOpenTrades}</td>
                  <td className="cell-wrap">{item.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="label">User Management</p>
            <h2>Registered Accounts ({users.length})</h2>
          </div>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Current Role</th>
                <th>Virtual Balance</th>
                <th>Trades</th>
                <th>Change Role</th>
              </tr>
            </thead>
            <tbody>
              {users.map((item) => {
                const account = item.paperAccounts?.[0];
                const lockedForActor = !canManageRoles || (!isSuperAdmin && item.level >= 5);
                return (
                  <tr key={item.id}>
                    <td><strong>{item.name}</strong></td>
                    <td>{item.email}</td>
                    <td>
                      <span className="role-badge">
                        {item.role} · Level {item.level}
                      </span>
                    </td>
                    <td>${account ? Number(account.balance).toLocaleString(undefined, { maximumFractionDigits: 2 }) : "0.00"}</td>
                    <td>{item._count?.paperTrades ?? 0}</td>
                    <td>
                      {canManageRoles ? (
                        <select
                          style={{ minWidth: 190 }}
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
                        <span>View Only</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="label">Activity Oversight</p>
            <h2>All Practice Trades ({trades.length})</h2>
          </div>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Side</th>
                <th>Market</th>
                <th>Trader</th>
                <th>Status</th>
                <th>Entry</th>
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
                  <td>{trade.user ? `${trade.user.name} (${trade.user.email})` : "Guest"}</td>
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
          {!trades.length && <p className="empty" style={{ marginTop: 12 }}>No practice trades have been opened yet.</p>}
        </div>
      </section>
    </div>
  );
}

export default Admin;
