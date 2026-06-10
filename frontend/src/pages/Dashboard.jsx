import { useEffect, useState } from "react";
import CandleChart from "../components/CandleChart.jsx";
import IndicatorPanel from "../components/IndicatorPanel.jsx";
import LiveActivityLog from "../components/LiveActivityLog.jsx";
import LivePriceCard from "../components/LivePriceCard.jsx";
import PaperTradePanel from "../components/PaperTradePanel.jsx";
import SignalCard from "../components/SignalCard.jsx";
import { getHistory, getMarketOptions } from "../api/marketApi.js";
import socket from "../sockets/socket.js";

function Dashboard() {
  const [connected, setConnected] = useState(socket.connected);
  const [symbol, setSymbol] = useState("BTCUSDT");
  const [interval, setIntervalValue] = useState("1m");
  const [options, setOptions] = useState({ symbols: ["BTCUSDT"], intervals: ["1m"] });
  const [livePrice, setLivePrice] = useState(null);
  const [candles, setCandles] = useState([]);
  const [latestSignal, setLatestSignal] = useState(null);
  const [logs, setLogs] = useState(["Waiting for backend connection..."]);
  const [alerts, setAlerts] = useState([]);

  function addLog(message) {
    setLogs((current) => [`${new Date().toLocaleTimeString()} - ${message}`, ...current].slice(0, 30));
  }

  function addAlert(alert) {
    setAlerts((current) => [{ ...alert, time: new Date().toLocaleTimeString() }, ...current].slice(0, 10));
  }

  useEffect(() => {
    getMarketOptions().then(setOptions).catch(() => null);
  }, []);

  useEffect(() => {
    let active = true;

    async function loadHistoryAndSubscribe() {
      setCandles([]);
      setLatestSignal(null);
      setLivePrice(null);
      try {
        const history = await getHistory({ symbol, interval, limit: 500 });
        if (active) {
          setCandles(history);
          addLog(`Loaded ${history.length} historical candles for ${symbol}:${interval}`);
        }
      } catch (error) {
        addLog(`History unavailable: ${error.response?.data?.message || error.message}`);
      }

      socket.emit("subscribe:symbol", { symbol, interval });
    }

    loadHistoryAndSubscribe();

    return () => {
      active = false;
      socket.emit("unsubscribe:symbol", { symbol, interval });
    };
  }, [symbol, interval]);

  useEffect(() => {
    function onConnect() {
      setConnected(true);
      socket.emit("subscribe:symbol", { symbol, interval });
      addLog("Connected to Socket.IO backend");
    }

    function onDisconnect() {
      setConnected(false);
      addAlert({ type: "ERROR", message: "Backend disconnected" });
      addLog("Disconnected from Socket.IO backend");
    }

    function onPrice(data) {
      if (data.symbol === symbol && data.interval === interval) setLivePrice(data.price);
    }

    function onCandle(candle) {
      if (candle.symbol !== symbol || candle.interval !== interval) return;
      setCandles((current) => {
        const existingIndex = current.findIndex((item) => item.openTime === candle.openTime);
        if (existingIndex >= 0) {
          const next = [...current];
          next[existingIndex] = candle;
          return next.slice(-500);
        }
        return [...current, candle].slice(-500);
      });
    }

    function onSignal(signal) {
      setLatestSignal(signal);
      addLog(`New ${signal.type} signal on ${signal.symbol || symbol}:${signal.interval || interval}`);
    }

    function onStatus(status) {
      addLog(status.message);
    }

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("market:price", onPrice);
    socket.on("market:candle", onCandle);
    socket.on("signal:new", onSignal);
    socket.on("bot:status", onStatus);
    socket.on("alert:new", addAlert);

    if (socket.connected) onConnect();

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("market:price", onPrice);
      socket.off("market:candle", onCandle);
      socket.off("signal:new", onSignal);
      socket.off("bot:status", onStatus);
      socket.off("alert:new", addAlert);
    };
  }, [symbol, interval]);

  return (
    <div className="dashboard-grid">
      <section className="panel controls-panel">
        <label>
          Symbol
          <select value={symbol} onChange={(event) => setSymbol(event.target.value)}>
            {options.symbols.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label>
          Interval
          <select value={interval} onChange={(event) => setIntervalValue(event.target.value)}>
            {options.intervals.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
      </section>
      <LivePriceCard symbol={symbol} price={livePrice} connected={connected} />
      <SignalCard signal={latestSignal} />
      <CandleChart candles={candles} symbol={symbol} interval={interval} />
      <div className="side-stack">
        <IndicatorPanel candles={candles} />
        <PaperTradePanel latestSignal={latestSignal} livePrice={livePrice} onLog={addLog} />
        <section className="panel">
          <div className="panel-header"><div><p className="label">Live Alerts</p><h2>Alerts</h2></div></div>
          <div className="log-list">
            {alerts.map((alert, index) => <p key={`${alert.message}-${index}`}>{alert.time} - {alert.message}</p>)}
            {!alerts.length && <p className="empty">No alerts yet.</p>}
          </div>
        </section>
        <LiveActivityLog logs={logs} />
      </div>
    </div>
  );
}

export default Dashboard;
