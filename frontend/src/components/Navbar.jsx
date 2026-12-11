import { useBotAlerts } from "../context/BotAlertContext.jsx";
import { useRegion } from "../context/RegionContext.jsx";

const ROLE_LABELS = {
  SUPER_ADMIN: "Super Admin",
  ADMIN: "Admin",
  MODERATOR: "Moderator",
  PRO_TRADER: "Pro Trader",
  TRADER: "Trader",
  USER: "Trader",
  VIEWER: "Viewer"
};

const NAV_ITEMS = [
  { id: "Dashboard", label: "Dashboard", group: "Trading" },
  { id: "Bot Alerts", label: "Bot Alerts", group: "Trading" },
  { id: "Market Screener", label: "Market Screener", group: "Trading" },
  { id: "Signals", label: "Signals", group: "Trading" },
  { id: "Paper Trading", label: "Paper Trading", group: "Trading" },
  { id: "Strategy Lab", label: "Strategy Lab", group: "Analysis" },
  { id: "AI Assistant", label: "AI Assistant", group: "Analysis" },
  { id: "Trade History", label: "Trade History", group: "Analysis" },
  { id: "Performance", label: "Performance", group: "Analysis" },
  { id: "Community", label: "Community", group: "Platform" },
  { id: "Settings", label: "Settings", group: "Platform" }
];

function TopBar({ activePage, onNavigate, user, onLogout }) {
  const { regions, region, regionCode, sessions, selectRegion } = useRegion();
  const botAlerts = useBotAlerts();
  const friendlyRole = ROLE_LABELS[user?.role] || user?.role || "Trader";
  const alertCount = botAlerts?.history?.length || 0;

  return (
    <header className="topbar">
      <div className="topbar-left">
        <span className="topbar-page-title">{activePage}</span>
        <span className="topbar-divider" />
        <span className="topbar-feed-meta">
          {region.flag} {region.exchangeLabel} · {region.timezone}
        </span>
        {sessions.length > 0 && (
          <div className="session-pills topbar-sessions">
            {sessions.map((s) => (
              <span key={s.name} className={`session-pill ${s.isOpen ? "open" : "closed"}`}>
                {s.name}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="topbar-right">
        <button
          type="button"
          className={botAlerts?.alertsEnabled ? "btn-sm btn-buy-outline" : "btn-sm btn-danger"}
          onClick={() => botAlerts?.toggleAlertsEnabled()}
          title="Enable or disable all live Buy, Sell, and Exit alerts"
        >
          {botAlerts?.alertsEnabled ? "Alerts: ON" : "Alerts: OFF"}
        </button>

        <button
          type="button"
          className={
            botAlerts?.audioBlocked
              ? "btn-sm btn-danger"
              : botAlerts?.soundEnabled
              ? "btn-sm btn-buy-outline"
              : "btn-sm"
          }
          onClick={() => (botAlerts?.audioBlocked ? botAlerts.previewAlertSound() : botAlerts?.toggleSound())}
          title={
            botAlerts?.audioBlocked
              ? "Click once to unlock your custom MP3 alert sound"
              : "Toggle custom MP3 alert sound"
          }
        >
          {botAlerts?.audioBlocked
            ? "Enable Sound"
            : botAlerts?.soundEnabled
            ? "Sound: ON"
            : "Sound: Muted"}
        </button>

        <button
          type="button"
          className={alertCount > 0 ? "btn-sm btn-primary" : "btn-sm"}
          onClick={() => onNavigate && onNavigate("Bot Alerts")}
          title="Open Buy / Sell / Exit Bot Alerts"
        >
          Feed {alertCount > 0 ? `(${alertCount})` : ""}
        </button>

        <label className="region-switcher">
          <span className="region-switcher-label">Region</span>
          <select
            aria-label="Select trading region"
            value={regionCode}
            onChange={(event) => selectRegion(event.target.value)}
          >
            {regions.map((item) => (
              <option key={item.code} value={item.code}>
                {item.flag} {item.shortName} ({item.currency})
              </option>
            ))}
          </select>
        </label>

        {user && (
          <div className="user-pill">
            <span>{user.name}</span>
            <span className="role-badge">
              {friendlyRole} · L{user.level ?? 1}
            </span>
          </div>
        )}

        {user && (
          <button type="button" className="btn-sm" onClick={onLogout}>
            Sign Out
          </button>
        )}
      </div>
    </header>
  );
}

function Sidebar({ activePage, onNavigate, user }) {
  const items =
    (user?.level ?? 0) >= 3
      ? [...NAV_ITEMS, { id: "Admin", label: "Admin Panel", group: "Platform" }]
      : NAV_ITEMS;

  const groups = ["Trading", "Analysis", "Platform"];

  return (
    <aside className="sidebar" aria-label="Main navigation">
      <div className="sidebar-brand">
        <div className="brand-mark" aria-hidden="true">CM</div>
        <div>
          <strong className="brand-name">CandleMind</strong>
          <span className="brand-sub">Live Trading Studio</span>
        </div>
      </div>

      <nav className="sidebar-nav">
        {groups.map((group) => (
          <div key={group} className="sidebar-group">
            <span className="sidebar-group-label">{group}</span>
            {items
              .filter((item) => item.group === group)
              .map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={activePage === item.id ? "sidebar-link active" : "sidebar-link"}
                  onClick={() => onNavigate(item.id)}
                >
                  {item.label}
                </button>
              ))}
          </div>
        ))}
      </nav>
    </aside>
  );
}

export { TopBar, Sidebar };
export default TopBar;
