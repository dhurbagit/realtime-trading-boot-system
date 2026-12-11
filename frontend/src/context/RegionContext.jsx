import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { getRegions } from "../api/marketApi";
import { getSettings, saveSettings } from "../api/settingsApi";

const FALLBACK_REGIONS = [
  {
    code: "GLOBAL",
    name: "Global (International)",
    shortName: "Global",
    flag: "🌍",
    timezone: "UTC",
    currency: "USD",
    currencySymbol: "$",
    usdRate: 1,
    exchangeLabel: "Binance Global",
    marketNote: "International public market feed via Binance Global."
  }
];

const RegionContext = createContext(null);

export function RegionProvider({ user, children }) {
  const [regions, setRegions] = useState(FALLBACK_REGIONS);
  const [sessions, setSessions] = useState([]);
  const [regionCode, setRegionCode] = useState(() => localStorage.getItem("selectedRegion") || "GLOBAL");

  useEffect(() => {
    getRegions()
      .then((data) => {
        if (data?.regions?.length) setRegions(data.regions);
        if (data?.sessions?.length) setSessions(data.sessions);
      })
      .catch(() => null);
  }, []);

  useEffect(() => {
    if (!user) return;
    getSettings()
      .then((saved) => {
        const storedLocal = localStorage.getItem("selectedRegion");
        if (!storedLocal && saved?.region) {
          setRegionCode(saved.region);
          localStorage.setItem("selectedRegion", saved.region);
        }
      })
      .catch(() => null);
  }, [user?.id]);

  const region = useMemo(() => {
    return regions.find((item) => item.code === regionCode) || regions[0] || FALLBACK_REGIONS[0];
  }, [regions, regionCode]);

  async function selectRegion(nextCode) {
    const normalized = String(nextCode || "GLOBAL").toUpperCase();
    setRegionCode(normalized);
    localStorage.setItem("selectedRegion", normalized);

    // Persist to user's BotSetting if allowed (Level >= 1)
    if (user && (user.level ?? 1) >= 1) {
      try {
        await saveSettings({ region: normalized });
      } catch {
        // Ignore persistence errors for read-only users or offline state
      }
    }
  }

  function formatLocalMoney(usdValue, decimals = 2) {
    if (usdValue === null || usdValue === undefined || Number.isNaN(Number(usdValue))) return "-";
    const converted = Number(usdValue) * Number(region.usdRate || 1);
    const digits = region.currency === "JPY" ? 0 : decimals;
    return `${region.currencySymbol}${converted.toLocaleString(undefined, {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits
    })}`;
  }

  function formatRegionTime(dateInput = new Date()) {
    try {
      const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
      return new Intl.DateTimeFormat(undefined, {
        timeZone: region.timezone || "UTC",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
      }).format(date);
    } catch {
      return new Date(dateInput).toLocaleTimeString();
    }
  }

  const value = useMemo(
    () => ({
      regions,
      sessions,
      region,
      regionCode: region.code,
      selectRegion,
      formatLocalMoney,
      formatRegionTime
    }),
    [regions, sessions, region]
  );

  return <RegionContext.Provider value={value}>{children}</RegionContext.Provider>;
}

export function useRegion() {
  const ctx = useContext(RegionContext);
  if (!ctx) {
    return {
      regions: FALLBACK_REGIONS,
      sessions: [],
      region: FALLBACK_REGIONS[0],
      regionCode: "GLOBAL",
      selectRegion: () => {},
      formatLocalMoney: (v) => (v != null ? `$${Number(v).toFixed(2)}` : "-"),
      formatRegionTime: (d) => new Date(d || Date.now()).toLocaleTimeString()
    };
  }
  return ctx;
}
