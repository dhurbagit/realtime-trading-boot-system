import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { getBotRules, saveBotRules } from "../api/settingsApi";
import socket from "../sockets/socket";
import { initAlertAudioUnlock, playSystemAlertSound, unlockAlertAudio } from "../utils/alertSound";

const DEFAULT_RULES = {
  entryRules: ["EMA_TREND", "RSI_ZONE", "MACD_CROSS", "BOLLINGER_BOUNCE", "VOLUME_SPIKE"],
  minRulesMatch: 2,
  exitRules: [
    "EXIT_STOP_LOSS",
    "EXIT_TAKE_PROFIT",
    "EXIT_TRAILING_STOP",
    "EXIT_REVERSE_SIGNAL",
    "EXIT_RSI_EXTREME"
  ],
  trailingStopPct: 0.6,
  autoCloseOnExit: true,
  alertChannels: {
    enabled: true,
    toast: true,
    sound: true,
    voice: false,
    browser: false,
    alertOnBuy: true,
    alertOnSell: true,
    alertOnExit: true,
    watchedSymbols: ["BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT", "XRPUSDT"]
  }
};

function speakAlert(alert) {
  try {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const text =
      alert.action === "EXIT"
        ? `Exit alert on ${alert.symbol || "your trade"}. ${alert.matchedRules?.[0] || alert.message}`
        : alert.action === "BUY" || alert.action === "SELL"
        ? `${alert.action} alert on ${alert.symbol} at ${Math.round(Number(alert.price || 0))} dollars.`
        : alert.message;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.05;
    window.speechSynthesis.speak(utterance);
  } catch {
    // Ignore unsupported browsers
  }
}

function sendDesktopNotification(alert) {
  try {
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    new Notification(`CandleMind ${alert.action} Alert${alert.symbol ? ` · ${alert.symbol}` : ""}`, {
      body: alert.message
    });
  } catch {
    // Ignore desktop notification errors
  }
}

const BotAlertContext = createContext(null);

export function BotAlertProvider({ user, children }) {
  const [rules, setRules] = useState(DEFAULT_RULES);
  const [catalog, setCatalog] = useState({ entryOptions: [], exitOptions: [] });
  const [toasts, setToasts] = useState([]);
  const [history, setHistory] = useState([]);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const rulesRef = useRef(rules);
  const recentSignaturesRef = useRef(new Map());

  useEffect(() => {
    rulesRef.current = rules;
  }, [rules]);

  useEffect(() => {
    initAlertAudioUnlock();
  }, []);

  useEffect(() => {
    if (!user) return;
    getBotRules()
      .then((data) => {
        if (data?.rules) setRules(data.rules);
        if (data?.catalog) setCatalog(data.catalog);
      })
      .catch(() => null);
  }, [user?.id]);

  function isDuplicateRecent(signature) {
    const now = Date.now();
    const prev = recentSignaturesRef.current.get(signature);
    if (prev && now - prev < 2500) return true;
    recentSignaturesRef.current.set(signature, now);

    // Trim old entries periodically
    if (recentSignaturesRef.current.size > 60) {
      for (const [k, ts] of recentSignaturesRef.current.entries()) {
        if (now - ts > 10000) recentSignaturesRef.current.delete(k);
      }
    }
    return false;
  }

  function shouldDeliverTradeAlert(alert) {
    const active = rulesRef.current;
    const ch = active.alertChannels || DEFAULT_RULES.alertChannels;

    if (alert.isTest) return true;
    if (ch.enabled === false) return false;

    if (ch.watchedSymbols?.length && alert.symbol && !ch.watchedSymbols.includes(alert.symbol)) {
      return false;
    }

    if (alert.action === "BUY" && !ch.alertOnBuy) return false;
    if (alert.action === "SELL" && !ch.alertOnSell) return false;
    if (alert.action === "EXIT" && !ch.alertOnExit) return false;

    if (alert.action === "BUY" || alert.action === "SELL") {
      const selected = new Set(active.entryRules || []);
      if (selected.has("STRONG_CONFIDENCE_ONLY") && Number(alert.confidence || 0) < 70) {
        return false;
      }
      if (selected.size > 0 && alert.matchedRuleIds?.length) {
        const matchedIds = alert.matchedRuleIds.filter((id) => selected.has(id));
        if (matchedIds.length < Math.min(active.minRulesMatch || 1, selected.size)) {
          return false;
        }
      }
    }

    if (alert.action === "EXIT") {
      const selectedExits = new Set(active.exitRules || []);
      if (selectedExits.size > 0 && alert.matchedRuleIds?.length) {
        const matchedExit = alert.matchedRuleIds.some((id) => selectedExits.has(id));
        if (!matchedExit) return false;
      }
    }

    return true;
  }

  async function deliverUnifiedAlert(alert, { forceSound = false } = {}) {
    const ch = rulesRef.current.alertChannels || DEFAULT_RULES.alertChannels;
    if (!alert.isTest && ch.enabled === false) return;

    const signature = `${alert.message || ""}`.trim().toLowerCase();
    if (signature && isDuplicateRecent(signature)) return;

    setHistory((prev) => [alert, ...prev].slice(0, 50));

    if (ch.toast || alert.isTest) {
      setToasts((prev) => [alert, ...prev].slice(0, 4));
    }

    if (ch.sound !== false || forceSound) {
      const result = await playSystemAlertSound({ force: forceSound || Boolean(alert.isTest) });
      setAudioBlocked(!result.played);
    }

    if (ch.voice) {
      speakAlert(alert);
    }

    if (ch.browser) {
      sendDesktopNotification(alert);
    }
  }

  useEffect(() => {
    if (!user) return undefined;

    function onBotTradeAlert(alert) {
      if (!shouldDeliverTradeAlert(alert)) return;
      deliverUnifiedAlert(alert);
    }

    function onServerPriceAlert(triggered) {
      const symbolName = triggered.symbol?.name || "MARKET";
      const condLabel = String(triggered.condition || "").replace("_", " ");
      const alertObj = {
        id: `price-alert-${triggered.id}-${Date.now()}`,
        action: "EXIT",
        symbol: symbolName,
        price: Number(triggered.triggeredPrice || triggered.targetValue || 0),
        matchedRules: [`${condLabel} ${Number(triggered.targetValue)}`],
        message: `Server Alert Triggered: ${symbolName} ${condLabel} ${Number(triggered.targetValue)}${triggered.note ? ` · ${triggered.note}` : ""}`,
        timestamp: new Date().toISOString()
      };
      deliverUnifiedAlert(alertObj);
    }

    function onGeneralAlert(raw) {
      if (!raw?.message) return;
      const msg = String(raw.message);
      const upperType = String(raw.type || "INFO").toUpperCase();
      let action = "INFO";
      if (/\bBUY\b/i.test(msg)) action = "BUY";
      else if (/\bSELL\b/i.test(msg)) action = "SELL";
      else if (/\b(EXIT|CLOSED|WON|LOST|STOP LOSS|TAKE PROFIT)\b/i.test(msg)) action = "EXIT";
      else if (upperType === "ERROR" || upperType === "DANGER") action = "WARNING";

      deliverUnifiedAlert({
        id: `sys-alert-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        action,
        symbol: raw.symbol || null,
        price: raw.price || null,
        message: msg,
        timestamp: new Date().toISOString()
      });
    }

    function onNewSignal(signal) {
      if (!signal || (signal.type !== "BUY" && signal.type !== "SELL")) return;
      const sym = signal.symbol?.name || signal.symbol || "BTCUSDT";
      const payload = {
        id: `sig-alert-${signal.id || Date.now()}`,
        action: signal.type,
        symbol: sym,
        interval: signal.interval || "1m",
        price: Number(signal.entryPrice || 0),
        stopLoss: signal.stopLoss ? Number(signal.stopLoss) : null,
        takeProfit: signal.takeProfit ? Number(signal.takeProfit) : null,
        confidence: signal.confidence ?? 70,
        matchedRules: signal.reason ? [signal.reason] : [],
        message: `${signal.type} signal on ${sym} (${signal.interval || "1m"}) at $${Number(signal.entryPrice || 0).toFixed(2)}`,
        timestamp: new Date().toISOString()
      };
      if (shouldDeliverTradeAlert(payload)) {
        deliverUnifiedAlert(payload);
      }
    }

    socket.on("bot:tradeAlert", onBotTradeAlert);
    socket.on("alert:triggered", onServerPriceAlert);
    socket.on("alert:new", onGeneralAlert);
    socket.on("signal:new", onNewSignal);

    return () => {
      socket.off("bot:tradeAlert", onBotTradeAlert);
      socket.off("alert:triggered", onServerPriceAlert);
      socket.off("alert:new", onGeneralAlert);
      socket.off("signal:new", onNewSignal);
    };
  }, [user?.id]);

  async function updateRules(nextRules) {
    setRules(nextRules);
    const saved = await saveBotRules(nextRules);
    if (saved?.rules) setRules(saved.rules);
    if (saved?.catalog) setCatalog(saved.catalog);
    return saved;
  }

  async function setAlertChannelFlag(key, value) {
    const nextRules = {
      ...rulesRef.current,
      alertChannels: {
        ...(rulesRef.current.alertChannels || DEFAULT_RULES.alertChannels),
        [key]: Boolean(value)
      }
    };
    setRules(nextRules);
    if (key === "enabled" && !value) {
      setToasts([]);
    }
    try {
      await saveBotRules(nextRules);
    } catch {
      // keep local state even if user is Viewer
    }
  }

  async function toggleAlertsEnabled() {
    const current = rulesRef.current.alertChannels?.enabled !== false;
    await setAlertChannelFlag("enabled", !current);
  }

  async function toggleAlertType(action) {
    const key =
      action === "BUY" ? "alertOnBuy" : action === "SELL" ? "alertOnSell" : "alertOnExit";
    const current = rulesRef.current.alertChannels?.[key] !== false;
    await setAlertChannelFlag(key, !current);
  }

  async function toggleSound() {
    const nextSound = !(rules.alertChannels?.sound !== false);
    const nextRules = {
      ...rules,
      alertChannels: { ...rules.alertChannels, sound: nextSound }
    };
    setRules(nextRules);
    if (nextSound) {
      await unlockAlertAudio();
      const res = await playSystemAlertSound({ force: true });
      setAudioBlocked(!res.played);
    }
    saveBotRules(nextRules).catch(() => null);
  }

  async function previewAlertSound() {
    await unlockAlertAudio();
    const res = await playSystemAlertSound({ force: true });
    setAudioBlocked(!res.played);
  }

  function pushLocalAlert({ action = "INFO", symbol = null, message }) {
    if (!message) return;
    deliverUnifiedAlert({
      id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      action,
      symbol,
      message,
      timestamp: new Date().toISOString()
    });
  }

  function dismissToast(id) {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }

  function clearHistory() {
    setHistory([]);
    setToasts([]);
  }

  const value = useMemo(
    () => ({
      rules,
      catalog,
      toasts,
      history,
      audioBlocked,
      alertsEnabled: rules.alertChannels?.enabled !== false,
      buyAlertsEnabled: rules.alertChannels?.alertOnBuy !== false,
      sellAlertsEnabled: rules.alertChannels?.alertOnSell !== false,
      exitAlertsEnabled: rules.alertChannels?.alertOnExit !== false,
      soundEnabled: rules.alertChannels?.sound !== false,
      setRules,
      updateRules,
      setAlertChannelFlag,
      toggleAlertsEnabled,
      toggleAlertType,
      toggleSound,
      previewAlertSound,
      pushLocalAlert,
      dismissToast,
      clearHistory
    }),
    [rules, catalog, toasts, history, audioBlocked]
  );

  return <BotAlertContext.Provider value={value}>{children}</BotAlertContext.Provider>;
}

export function useBotAlerts() {
  return useContext(BotAlertContext);
}
