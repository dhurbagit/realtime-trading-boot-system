const pages = ["Dashboard", "Market", "Signals", "Paper Trading", "Trade Journal", "Analytics", "Backtesting", "Settings"];

function Navbar({ activePage, onNavigate, user, onLogout }) {
  return (
    <header className="navbar">
      <div>
        <p className="eyebrow">Trading Monitor Bot</p>
        <h1>{user ? `Real-Time Trading Tracking Bot` : "Login Required"}</h1>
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
        {user && <button type="button" onClick={onLogout}>Logout</button>}
      </nav>
    </header>
  );
}

export default Navbar;
