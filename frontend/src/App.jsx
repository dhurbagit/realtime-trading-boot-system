import { useMemo, useState } from "react";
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

function App() {
  const [activePage, setActivePage] = useState("Dashboard");
  const [user, setUser] = useState(() => {
    const token = localStorage.getItem("authToken");
    return token ? { name: "Demo User" } : null;
  });

  function handleLogout() {
    localStorage.removeItem("authToken");
    setUser(null);
  }

  const page = useMemo(() => {
    if (activePage === "Market") return <Market />;
    if (activePage === "Signals") return <Signals />;
    if (activePage === "Paper Trading") return <PaperTrading />;
    if (activePage === "Trade Journal") return <TradeJournal />;
    if (activePage === "Analytics") return <Analytics />;
    if (activePage === "Backtesting") return <Backtesting />;
    if (activePage === "Settings") return <Settings />;
    return <Dashboard />;
  }, [activePage]);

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
