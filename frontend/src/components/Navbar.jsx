const basePages = [
  "Dashboard",
  "AI Coach",
  "Market",
  "Signals",
  "Paper Trading",
  "Trade Journal",
  "Analytics",
  "Backtesting",
  "Settings"
];

function Navbar({ activePage, onNavigate, user, onLogout }) {
  const pages = (user?.level ?? 0) >= 3 ? [...basePages, "Admin"] : basePages;

  return (
    <header className="navbar">
      <div>
        <p className="eyebrow">Trading Monitor Bot</p>
        <h1>{user ? "Real-Time Trading Tracking Bot" : "Login Required"}</h1>
        {user && (
          <p className="user-meta">
            <span>{user.name}</span>
            <span className="role-badge">
              {user.role || "USER"} · L{user.level ?? 1}
            </span>
          </p>
        )}
      </div>
      <nav className="nav-tabs">
        {pages.map((page) => (
          <button
            key={page}
            className={activePage === page ? "active" : ""}
            onClick={() => onNavigate(page)}
            type="button"
          >
            {page}
          </button>
        ))}
        {user && (
          <button type="button" onClick={onLogout}>
            Logout
          </button>
        )}
      </nav>
    </header>
  );
}

export default Navbar;
