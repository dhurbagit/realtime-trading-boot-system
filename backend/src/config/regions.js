const REGIONS = [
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
    restEndpoints: [
      "https://api.binance.com/api/v3/klines",
      "https://data-api.binance.vision/api/v3/klines"
    ],
    wsEndpoints: [
      "wss://stream.binance.com:9443/ws",
      "wss://data-stream.binance.vision/ws"
    ],
    preferredSymbols: ["BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT", "XRPUSDT"],
    marketNote: "International public market feed via Binance Global with Binance Vision automatic failover."
  },
  {
    code: "US",
    name: "United States (New York)",
    shortName: "USA",
    flag: "🇺🇸",
    timezone: "America/New_York",
    currency: "USD",
    currencySymbol: "$",
    usdRate: 1,
    exchangeLabel: "Binance.US / Vision",
    restEndpoints: [
      "https://api.binance.us/api/v3/klines",
      "https://data-api.binance.vision/api/v3/klines"
    ],
    wsEndpoints: [
      "wss://stream.binance.us:9443/ws",
      "wss://data-stream.binance.vision/ws"
    ],
    preferredSymbols: ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT", "XRPUSDT"],
    marketNote: "Uses US-accessible Binance.US and Binance Vision market data feeds to avoid HTTP 451 geo-blocks."
  },
  {
    code: "EU",
    name: "Europe (Frankfurt / CET)",
    shortName: "Europe",
    flag: "🇪🇺",
    timezone: "Europe/Berlin",
    currency: "EUR",
    currencySymbol: "€",
    usdRate: 0.92,
    exchangeLabel: "Binance Global / Vision",
    restEndpoints: [
      "https://data-api.binance.vision/api/v3/klines",
      "https://api.binance.com/api/v3/klines"
    ],
    wsEndpoints: [
      "wss://data-stream.binance.vision/ws",
      "wss://stream.binance.com:9443/ws"
    ],
    preferredSymbols: ["BTCUSDT", "ETHUSDT", "SOLUSDT", "XRPUSDT", "BNBUSDT"],
    marketNote: "MiCA-aware paper-trading mode with European timezone & EUR value preview."
  },
  {
    code: "UK",
    name: "United Kingdom (London)",
    shortName: "UK",
    flag: "🇬🇧",
    timezone: "Europe/London",
    currency: "GBP",
    currencySymbol: "£",
    usdRate: 0.79,
    exchangeLabel: "Binance Vision Public",
    restEndpoints: [
      "https://data-api.binance.vision/api/v3/klines",
      "https://api.binance.com/api/v3/klines"
    ],
    wsEndpoints: [
      "wss://data-stream.binance.vision/ws",
      "wss://stream.binance.com:9443/ws"
    ],
    preferredSymbols: ["BTCUSDT", "ETHUSDT", "SOLUSDT", "XRPUSDT", "BNBUSDT"],
    marketNote: "Uses public Binance Vision data stream for UK-friendly paper trading & GBP display."
  },
  {
    code: "NP",
    name: "Nepal (Kathmandu / NPT)",
    shortName: "Nepal",
    flag: "🇳🇵",
    timezone: "Asia/Kathmandu",
    currency: "NPR",
    currencySymbol: "Rs ",
    usdRate: 136.5,
    exchangeLabel: "Binance Global / Vision",
    restEndpoints: [
      "https://api.binance.com/api/v3/klines",
      "https://data-api.binance.vision/api/v3/klines"
    ],
    wsEndpoints: [
      "wss://stream.binance.com:9443/ws",
      "wss://data-stream.binance.vision/ws"
    ],
    preferredSymbols: ["BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT", "XRPUSDT"],
    marketNote: "Educational paper-trading & market simulation mode in NPT (UTC+5:45) with NPR conversion."
  },
  {
    code: "IN",
    name: "India (Mumbai / IST)",
    shortName: "India",
    flag: "🇮🇳",
    timezone: "Asia/Kolkata",
    currency: "INR",
    currencySymbol: "₹",
    usdRate: 84.5,
    exchangeLabel: "Binance Global / Vision",
    restEndpoints: [
      "https://api.binance.com/api/v3/klines",
      "https://data-api.binance.vision/api/v3/klines"
    ],
    wsEndpoints: [
      "wss://stream.binance.com:9443/ws",
      "wss://data-stream.binance.vision/ws"
    ],
    preferredSymbols: ["BTCUSDT", "ETHUSDT", "SOLUSDT", "XRPUSDT", "BNBUSDT"],
    marketNote: "IST (UTC+5:30) timestamps and INR equivalent preview for Indian paper traders."
  },
  {
    code: "SG",
    name: "Singapore (APAC)",
    shortName: "Singapore",
    flag: "🇸🇬",
    timezone: "Asia/Singapore",
    currency: "SGD",
    currencySymbol: "S$",
    usdRate: 1.34,
    exchangeLabel: "Binance Global / Vision",
    restEndpoints: [
      "https://data-api.binance.vision/api/v3/klines",
      "https://api.binance.com/api/v3/klines"
    ],
    wsEndpoints: [
      "wss://data-stream.binance.vision/ws",
      "wss://stream.binance.com:9443/ws"
    ],
    preferredSymbols: ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT", "XRPUSDT"],
    marketNote: "Asia-Pacific feed routing via Binance Vision with SGT timestamps & SGD preview."
  },
  {
    code: "JP",
    name: "Japan (Tokyo / JST)",
    shortName: "Japan",
    flag: "🇯🇵",
    timezone: "Asia/Tokyo",
    currency: "JPY",
    currencySymbol: "¥",
    usdRate: 153,
    exchangeLabel: "Binance Vision Public",
    restEndpoints: [
      "https://data-api.binance.vision/api/v3/klines",
      "https://api.binance.com/api/v3/klines"
    ],
    wsEndpoints: [
      "wss://data-stream.binance.vision/ws",
      "wss://stream.binance.com:9443/ws"
    ],
    preferredSymbols: ["BTCUSDT", "ETHUSDT", "XRPUSDT", "SOLUSDT", "BNBUSDT"],
    marketNote: "Tokyo session focus with JST timestamps and JPY equivalent display."
  },
  {
    code: "AE",
    name: "UAE / Middle East (Dubai)",
    shortName: "UAE",
    flag: "🇦🇪",
    timezone: "Asia/Dubai",
    currency: "AED",
    currencySymbol: "AED ",
    usdRate: 3.67,
    exchangeLabel: "Binance Global",
    restEndpoints: [
      "https://api.binance.com/api/v3/klines",
      "https://data-api.binance.vision/api/v3/klines"
    ],
    wsEndpoints: [
      "wss://stream.binance.com:9443/ws",
      "wss://data-stream.binance.vision/ws"
    ],
    preferredSymbols: ["BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT", "XRPUSDT"],
    marketNote: "Dubai (GST / UTC+4) trading hours with AED display and direct Binance Global feed."
  },
  {
    code: "AU",
    name: "Australia (Sydney)",
    shortName: "Australia",
    flag: "🇦🇺",
    timezone: "Australia/Sydney",
    currency: "AUD",
    currencySymbol: "A$",
    usdRate: 1.54,
    exchangeLabel: "Binance Global / Vision",
    restEndpoints: [
      "https://data-api.binance.vision/api/v3/klines",
      "https://api.binance.com/api/v3/klines"
    ],
    wsEndpoints: [
      "wss://data-stream.binance.vision/ws",
      "wss://stream.binance.com:9443/ws"
    ],
    preferredSymbols: ["BTCUSDT", "ETHUSDT", "SOLUSDT", "XRPUSDT", "BNBUSDT"],
    marketNote: "Sydney session schedule with AUD equivalent pricing and public market feed."
  },
  {
    code: "BR",
    name: "Brazil / LatAm (São Paulo)",
    shortName: "Brazil",
    flag: "🇧🇷",
    timezone: "America/Sao_Paulo",
    currency: "BRL",
    currencySymbol: "R$",
    usdRate: 5.85,
    exchangeLabel: "Binance Global",
    restEndpoints: [
      "https://api.binance.com/api/v3/klines",
      "https://data-api.binance.vision/api/v3/klines"
    ],
    wsEndpoints: [
      "wss://stream.binance.com:9443/ws",
      "wss://data-stream.binance.vision/ws"
    ],
    preferredSymbols: ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT", "XRPUSDT"],
    marketNote: "Latin America BRT timezone with BRL value conversion and Binance Global feed."
  }
];

const REGION_MAP = new Map(REGIONS.map((item) => [item.code, item]));

function getRegion(code) {
  const normalized = String(code || "GLOBAL").toUpperCase();
  return REGION_MAP.get(normalized) || REGION_MAP.get("GLOBAL");
}

function isValidRegion(code) {
  return REGION_MAP.has(String(code || "").toUpperCase());
}

function getActiveGlobalSessions(date = new Date()) {
  const utcHour = date.getUTCHours();
  const sessions = [
    { name: "Sydney", region: "AU", openUtc: 22, closeUtc: 7 },
    { name: "Tokyo", region: "JP", openUtc: 0, closeUtc: 9 },
    { name: "London", region: "UK", openUtc: 8, closeUtc: 17 },
    { name: "New York", region: "US", openUtc: 13, closeUtc: 22 }
  ];

  return sessions.map((s) => {
    const isOpen =
      s.openUtc < s.closeUtc
        ? utcHour >= s.openUtc && utcHour < s.closeUtc
        : utcHour >= s.openUtc || utcHour < s.closeUtc;
    return { ...s, isOpen };
  });
}

module.exports = {
  REGIONS,
  getRegion,
  isValidRegion,
  getActiveGlobalSessions
};
