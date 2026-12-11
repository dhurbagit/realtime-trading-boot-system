import { useEffect, useMemo, useState } from "react";
import { Sidebar, TopBar } from "./components/Navbar.jsx";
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
import ScreenerAlerts from "./pages/ScreenerAlerts.jsx";
import Community from "./pages/Community.jsx";
import AlertStudio from "./pages/AlertStudio.jsx";
import LiveTradeAlertsOverlay from "./components/LiveTradeAlertsOverlay.jsx";
import { RegionProvider } from "./context/RegionContext.jsx";
import { BotAlertProvider } from "./context/BotAlertContext.jsx";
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
    if (activePage === "Bot Alerts") return <AlertStudio />;
    if (activePage === "Market Screener") return <ScreenerAlerts />;
    if (activePage === "Strategy Lab") return <Backtesting />;
    if (activePage === "AI Assistant") return <AiAssistant user={user} />;
    if (activePage === "Community") return <Community />;
    if (activePage === "Market") return <Market />;
    if (activePage === "Signals") return <Signals />;
    if (activePage === "Paper Trading") return <PaperTrading />;
    if (activePage === "Trade History") return <TradeJournal />;
    if (activePage === "Performance") return <Analytics />;
    if (activePage === "Settings") return <Settings user={user} />;
    if (activePage === "Admin" && (user?.level ?? 0) >= 3) return <Admin user={user} />;
    return <Dashboard />;
  }, [activePage, user]);

  if (loadingAuth) {
    return (
      <section className="auth-shell">
        <div className="panel auth-panel">
          <p className="label">CandleMind</p>
          <h2>Loading your workspace...</h2>
          <p className="helper-text" style={{ marginBottom: 0 }}>
            Checking your session and connecting to live markets.
          </p>
        </div>
      </section>
    );
  }

  if (!user) {
    return <Auth onAuthenticated={setUser} />;
  }

  return (
    <RegionProvider user={user}>
      <BotAlertProvider user={user}>
        <div className="app-shell">
          <Sidebar activePage={activePage} onNavigate={setActivePage} user={user} />
          <div className="app-main">
            <TopBar
              activePage={activePage}
              onNavigate={setActivePage}
              user={user}
              onLogout={handleLogout}
            />
            <main className="page-shell">{page}</main>
          </div>
          <LiveTradeAlertsOverlay />
        </div>
      </BotAlertProvider>
    </RegionProvider>
  );
}

export default App;
