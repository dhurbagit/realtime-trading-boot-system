import { useEffect, useMemo, useState } from "react";
import Navbar from "./components/Navbar.jsx";
import Auth from "./pages/Auth.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Market from "./pages/Market.jsx";
import Signals from "./pages/Signals.jsx";
import PaperTrading from "./pages/PaperTrading.jsx";
import Settings from "./pages/Settings.jsx";
import TradeJournal from "./pages/TradeJournal.jsx";
import Analytics from "./pages/Analytics.jsx";
import Backtesting from "./pages/Backtesting.jsx";
import Admin from "./pages/Admin.jsx";
import AiAssistant from "./pages/AiAssistant.jsx";
import { me } from "./api/authApi.js";

function App() {
  const [activePage, setActivePage] = useState("Dashboard");
  const [user, setUser] = useState(null);
  const [loadingAuth, setLoadingAuth] = useState(() => Boolean(localStorage.getItem("authToken")));

  useEffect(() => {
    const token = localStorage.getItem("authToken");
    if (!token) {
      setLoadingAuth(false);
      return;
    }

    me()
      .then((data) => {
        setUser(data.user || null);
      })
      .catch(() => {
        localStorage.removeItem("authToken");
        setUser(null);
      })
      .finally(() => {
        setLoadingAuth(false);
      });
  }, []);

  function handleLogout() {
    localStorage.removeItem("authToken");
    setUser(null);
    setActivePage("Dashboard");
  }

  const page = useMemo(() => {
    if (activePage === "AI Coach") return <AiAssistant user={user} />;
    if (activePage === "Market") return <Market />;
    if (activePage === "Signals") return <Signals />;
    if (activePage === "Paper Trading") return <PaperTrading />;
    if (activePage === "Trade Journal") return <TradeJournal />;
    if (activePage === "Analytics") return <Analytics />;
    if (activePage === "Backtesting") return <Backtesting />;
    if (activePage === "Settings") return <Settings user={user} />;
    if (activePage === "Admin" && (user?.level ?? 0) >= 3) return <Admin user={user} />;
    return <Dashboard />;
  }, [activePage, user]);

  if (loadingAuth) {
    return (
      <section className="auth-shell">
        <div className="panel auth-panel">
          <p className="label">Paper Trading Platform</p>
          <h2>Restoring session...</h2>
        </div>
      </section>
    );
  }

  if (!user) {
    return <Auth onAuthenticated={setUser} />;
  }

  return (
    <div className="app-shell">
      <Navbar activePage={activePage} onNavigate={setActivePage} user={user} onLogout={handleLogout} />
      <main className="page-shell">{page}</main>
    </div>
  );
}

export default App;
