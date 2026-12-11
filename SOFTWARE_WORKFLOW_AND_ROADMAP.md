# CandleMind — Software Workflow, Architecture, Functionality & Product Roadmap

> **Project:** CandleMind Real-Time Crypto Market & Paper-Trading Bot Platform  
> **Repository:** `/home/kali/Documents/Project/project/CandleMind-v1/realtime-trading-boot-system`  
> **Status:** Live Paper-Trading & Market Study Edition (v2.0)  
> **Last Updated:** 2026-12-11

---

## 1. Executive Summary

**CandleMind** is a full-stack, real-time cryptocurrency monitoring, technical analysis, AI-assisted coaching, and paper-trading studio modeled around **TradingView's core workflow** while enforcing a **paper-trading-first safety architecture**.

It combines:
- **Live Exchange Streams & Continuous Database Sync** (Binance Global, Binance.US, Binance Vision → PostgreSQL 18 via Prisma ORM)
- **Full-Screen Dual-Engine Interactive Charts** (CandleMind Live-DB Lightweight Charts + Official TradingView Pro Widget)
- **Multi-Rule Real-Time Buy / Sell / Exit Alert Engine** with custom MP3 audio, voice announcements, desktop alerts, and 1-click trade popups
- **Google Gemini AI Trading Copilot** (`@google/genai` Interactions API) embedded across chat, market briefs, signals, backtests, Pine Script authoring, and community ideas
- **Global Multi-Region Support** (11 world regions with regional feed routing, local currency conversion, timezones, and active market sessions)
- **Role-Based Access Control (Levels 0–5)** with an Admin Panel and idempotent live database seeders

---

## 2. System Architecture & End-to-End Software Workflow

### 2.1 High-Level Architecture

```mermaid
flowchart LR
    subgraph External["External Live Providers"]
        BIN["Binance REST & WebSocket (Global / US / Vision)"]
        TV["TradingView Widgets (Charts, Calendar, News)"]
        GEM["Google Gemini API (@google/genai Interactions)"]
    end

    subgraph Backend["Node.js + Express + Socket.IO (Port 5000)"]
        SYNC["Live Market Sync Job (All 5 Pairs)"]
        IND["Indicator & Signal Engine (EMA, RSI, MACD, BB, ATR)"]
        ALERT["Real-Time Buy/Sell/Exit Alert Engine"]
        PAPER["Paper Trading & Risk Engine"]
        TVAPI["TradingView Features API (Screener, Pine, Drawings, Community, Brokers)"]
        AIAPI["Gemini AI Service (Fallback Chain)"]
        AUTH["JWT Auth & Level 0-5 RBAC"]
    end

    subgraph DB["PostgreSQL 18 (Port 55432)"]
        PG[("realtime_monitoring_db (18 Prisma Tables)")]
    end

    subgraph Frontend["React 18 + Vite Terminal UI (Port 5173)"]
        UI["Full-Screen Sidebar + TopBar Shell"]
        CHART["CandleMind Live Chart / TradingView Pro"]
        TOAST["Global Alert Context + MP3 Audio Engine"]
        COPILOT["Gemini AI Coach + Dynamic Buy/Sell Bar"]
    end

    BIN --> SYNC
    SYNC --> IND
    IND --> ALERT
    SYNC <--> PG
    IND --> PG
    PAPER <--> PG
    TVAPI <--> PG
    AIAPI <--> GEM
    AIAPI <--> PG
    AUTH <--> PG

    Backend <-->|"REST + Socket.IO"| Frontend
    TV --> UI
    ALERT -->|"bot:tradeAlert / alert:triggered"| TOAST
```

### 2.2 Real-Time Market & Trade Execution Sequence

```mermaid
sequenceDiagram
    participant B as Binance WS/REST
    participant S as Backend Sync & Services
    participant DB as PostgreSQL (Prisma)
    participant AI as Gemini AI
    participant UI as React Terminal UI

    B->>S: Live kline tick (BTC, ETH, BNB, SOL, XRP)
    S->>UI: Emit market:price & market:candle
    loop Every 5 seconds (Forming Candle)
        S->>DB: Upsert live Candle
        S->>DB: Check PriceAlert & open PaperTrade SL/TP/Trailing
        S-->>UI: Emit bot:tradeAlert + alert:triggered (plays alert-sound.mp3)
    end
    Note over B,S: Candle Closes (1m)
    S->>DB: Save closed Candle + Indicator + Signal
    S->>UI: Emit signal:new & bot:tradeAlert (BUY/SELL/EXIT)
    UI->>AI: User asks "Am I good to buy?" / clicks AI Summary
    AI->>UI: Plain-English analysis + structured tradeAction (Entry/SL/TP)
    UI->>S: User clicks Buy / Sell / Close (from Dashboard, AI, or Alert Toast)
    S->>DB: Create/Close PaperTrade & update PaperAccount equity/P&L
    S->>UI: Broadcast paperTrade:update + play alert-sound.mp3
```

### 2.3 Continuous Background Runtime Jobs
Started automatically on server boot in [liveMarketSync.job.js](file:///home/kali/Documents/Project/project/CandleMind-v1/realtime-trading-boot-system/backend/src/jobs/liveMarketSync.job.js):
1. **Live 1-Minute WebSocket Streams** for all 5 pairs (`BTCUSDT`, `ETHUSDT`, `BNBUSDT`, `SOLUSDT`, `XRPUSDT`):
   - Emits real-time price ticks and live candles over Socket.IO.
   - Upserts the currently forming candle into PostgreSQL every **5 seconds** so DB data changes at runtime.
   - Evaluates active **Price/RSI Server Alerts** and **Open Trade Exit Rules** (Stop Loss, Take Profit, Trailing Stop, Reverse Signal, RSI Extreme).
2. **60-Second Live Market Screener Snapshots**:
   - Pulls live 24h tickers from Binance, combines them with stored EMA20/EMA50/RSI14 indicators, computes technical ratings (`STRONG BUY` to `STRONG SELL`), inserts historical rows into `MarketSnapshot`, and broadcasts `screener:update`.
3. **5-Minute Multi-Timeframe History Sync**:
   - Keeps `5m`, `15m`, and `1h` candles continuously refreshed in PostgreSQL for market study and Pine Script backtesting.

---

## 3. Complete Functionality Inventory (Built So Far)

### 3.1 Authentication, Roles & Access Levels (Levels 0–5)
Implemented in [roles.js](file:///home/kali/Documents/Project/project/CandleMind-v1/realtime-trading-boot-system/backend/src/config/roles.js), [auth.middleware.js](file:///home/kali/Documents/Project/project/CandleMind-v1/realtime-trading-boot-system/backend/src/middleware/auth.middleware.js), [auth.controller.js](file:///home/kali/Documents/Project/project/CandleMind-v1/realtime-trading-boot-system/backend/src/controllers/auth.controller.js), and [Admin.jsx](file:///home/kali/Documents/Project/project/CandleMind-v1/realtime-trading-boot-system/frontend/src/pages/Admin.jsx).

| Level | Role | Seeded Login | Starting Paper Balance | Capabilities |
| :---: | :--- | :--- | :---: | :--- |
| **5** | `SUPER_ADMIN` | `superadmin@tradingbot.com` / `SuperAdmin@123` | \$250,000 | Full platform control, manage all roles (0–5), rotate Gemini API key & models |
| **4** | `ADMIN` | `admin@tradingbot.com` / `Admin@123` | \$100,000 | Admin Panel, manage users & roles (0–4), view all platform trades, update Gemini config |
| **3** | `MODERATOR` | `moderator@tradingbot.com` / `Moderator@123` | \$25,000 | Read-only Admin overview, users/trades oversight, full paper trading |
| **2** | `PRO_TRADER` | `pro@tradingbot.com` / `ProTrader@123` | \$50,000 | Expanded trade limits (up to 10 open trades), AI explanations, Strategy Lab |
| **1** | `TRADER` / `USER` | `trader@tradingbot.com` / `Trader@123` | \$10,000 | Standard paper trading, alerts, Pine Script backtesting, Community, AI Assistant |
| **0** | `VIEWER` | `viewer@tradingbot.com` / `Viewer@123` | \$0 | Read-only market monitor, charts, screener & signals (write routes blocked with `403`) |

### 3.2 TradingView Core Feature Suite (All 5 Pillars)
1. **Interactive Charts & Indicators** — [CandleChart.jsx](file:///home/kali/Documents/Project/project/CandleMind-v1/realtime-trading-boot-system/frontend/src/components/CandleChart.jsx), [TradingViewWidget.jsx](file:///home/kali/Documents/Project/project/CandleMind-v1/realtime-trading-boot-system/frontend/src/components/TradingViewWidget.jsx)
   - Toggle seamlessly between **CandleMind Live DB Chart** and **Official TradingView Pro Chart** (`BINANCE:` globally, `BINANCEUS:` for US region).
   - Chart types (`Candles`, `Area`, `Line`), readable candle presets (`30`, `60`, `120`, `All`), `Zoom +`/`-`, `Latest`, **Full Screen (`Esc`)**, live OHLCV hover bar with Bullish/Bearish % badge.
   - Toggleable **EMA 20 / 50 / 200**, **Bollinger Bands**, **Volume Histogram**, **Active Signal SL/TP Lines**, and **Persistent Horizontal Price Level Drawings** saved in PostgreSQL (`ChartDrawing`).
2. **Pine Script & Backtesting Studio (`Strategy Lab`)** — [Backtesting.jsx](file:///home/kali/Documents/Project/project/CandleMind-v1/realtime-trading-boot-system/frontend/src/pages/Backtesting.jsx), [tradingview.service.js](file:///home/kali/Documents/Project/project/CandleMind-v1/realtime-trading-boot-system/backend/src/services/tradingview.service.js)
   - Built-in Pine Script v5 editor + 4 ready templates (*EMA Crossover*, *RSI Mean Reversion*, *MACD Momentum*, *Bollinger Reversal*).
   - **Write with Gemini AI**: Generates Pine Script v5 strategies from plain English.
   - Save/Load/Delete scripts in PostgreSQL (`PineScript`), execute strategies directly against **real historical PostgreSQL candles**, archive every run in `BacktestRun`, and get AI strategy feedback.
3. **Screeners, Alerts & Market Data (`Market Screener`)** — [ScreenerAlerts.jsx](file:///home/kali/Documents/Project/project/CandleMind-v1/realtime-trading-boot-system/frontend/src/pages/ScreenerAlerts.jsx)
   - Live Crypto Screener table backed by PostgreSQL `MarketSnapshot` (24h price, local currency, 24h change %, high/low, RSI14, technical rating).
   - Historical Snapshot Timeline per coin for market study.
   - **Server-Side Price & RSI Alerts** (`PriceAlert`) evaluated live on every tick.
   - Embedded **TradingView Global Economic Calendar** and **Crypto & Macro News Feed**.
4. **Paper Trading & Broker Integration (`Paper Trading`)** — [PaperTrading.jsx](file:///home/kali/Documents/Project/project/CandleMind-v1/realtime-trading-boot-system/frontend/src/pages/PaperTrading.jsx), [PaperTradePanel.jsx](file:///home/kali/Documents/Project/project/CandleMind-v1/realtime-trading-boot-system/frontend/src/components/PaperTradePanel.jsx)
   - Virtual-money paper account (`PaperAccount`) + live open/close trade tracking (`PaperTrade`) with real-time Unrealized P/L and automatic SL/TP/Trailing Stop execution.
   - Dynamic **Quick Buy & Sell** buttons on Dashboard + **Third-Party Exchange/Broker Hub** (`ExchangeAccount` with **AES-256-GCM** encrypted keys, starting in Standby mode for safety).
5. **Community & Ideas (`Community`)** — [Community.jsx](file:///home/kali/Documents/Project/project/CandleMind-v1/realtime-trading-boot-system/frontend/src/pages/Community.jsx)
   - Publish chart setups with 1-click live price auto-fill (`Entry / SL / TP`), bias (`LONG` / `SHORT` / `NEUTRAL`), symbol/bias filters, upvotes, persistent discussion comments (`IdeaComment`), and **Ask AI to Review**.

### 3.3 Real-Time Multi-Rule Buy / Sell / Exit Alert & Sound System
Implemented in [alertEngine.service.js](file:///home/kali/Documents/Project/project/CandleMind-v1/realtime-trading-boot-system/backend/src/services/alertEngine.service.js), [BotAlertContext.jsx](file:///home/kali/Documents/Project/project/CandleMind-v1/realtime-trading-boot-system/frontend/src/context/BotAlertContext.jsx), [LiveTradeAlertsOverlay.jsx](file:///home/kali/Documents/Project/project/CandleMind-v1/realtime-trading-boot-system/frontend/src/components/LiveTradeAlertsOverlay.jsx), [AlertStudio.jsx](file:///home/kali/Documents/Project/project/CandleMind-v1/realtime-trading-boot-system/frontend/src/pages/AlertStudio.jsx), and [alertSound.js](file:///home/kali/Documents/Project/project/CandleMind-v1/realtime-trading-boot-system/frontend/src/utils/alertSound.js):
- **6 Multi-Select Entry Rules:** EMA 20/50 Trend, RSI Momentum/Reversal, MACD Histogram, Bollinger Edge Bounce, Volume Surge, Strict High-Confidence Filter + configurable minimum matching rules (`1–4`).
- **5 Multi-Select Exit & Protection Rules:** Stop Loss, Take Profit, Dynamic Trailing Stop (`%`), Opposite Signal Exit, RSI Extreme Profit-Lock + Auto-Close vs Manual Confirm toggle.
- **Unified System Audio Engine:** Plays the user's custom uploaded [alert-sound.mp3](file:///home/kali/Documents/Project/project/CandleMind-v1/realtime-trading-boot-system/frontend/public/sounds/alert-sound.mp3) via Web Audio `AudioBuffer` (with HTML5 MP3 fallback & automatic first-gesture unlock) on **every alert type** AND on **Buy / Sell / Close Trade** actions.
- **Granular Enable / Disable Controls:** Master `Alerts: ON/OFF` & `Sound: ON/Muted` in Top Bar, `All / Buy / Sell / Exit` toggles in Dashboard Alerts, and inline **Disable Buy / Disable Sell / Disable Exit / Disable All Alerts** buttons right inside every floating alert popup.

### 3.4 Google Gemini AI Copilot (`@google/genai` Interactions API)
Implemented in [gemini.service.js](file:///home/kali/Documents/Project/project/CandleMind-v1/realtime-trading-boot-system/backend/src/services/gemini.service.js), [AiAssistant.jsx](file:///home/kali/Documents/Project/project/CandleMind-v1/realtime-trading-boot-system/frontend/src/pages/AiAssistant.jsx), and [TradeActionBar.jsx](file:///home/kali/Documents/Project/project/CandleMind-v1/realtime-trading-boot-system/frontend/src/components/TradeActionBar.jsx):
- Uses `gemini-3.5-flash-lite` as fast primary with automatic fallback to `gemini-4-hydrogen` and `gemini-3.1-flash-lite`.
- Stateful multi-turn conversations (`previous_interaction_id`) grounded in live candles, indicators, signals, paper balance, trades, and active World Region.
- **Actionable Dynamic Trade Bar:** Every AI chat reply and Dashboard AI Summary returns a structured `tradeAction` (`BUY` / `SELL` / `HOLD` + Entry, SL, TP, Suggested Quantity) rendering live **Buy Now** / **Sell Now** buttons right inside the answer.
- Powers signal explanations, performance coaching, backtest reviews, Pine Script generation, and community idea critiques.

### 3.5 Multi-Region Global Trading Support (11 World Regions)
Implemented in [regions.js](file:///home/kali/Documents/Project/project/CandleMind-v1/realtime-trading-boot-system/backend/src/config/regions.js) and [RegionContext.jsx](file:///home/kali/Documents/Project/project/CandleMind-v1/realtime-trading-boot-system/frontend/src/context/RegionContext.jsx):
- Regions: **Global (`USD`)**, **USA (`USD`, Binance.US)**, **Europe (`EUR`)**, **UK (`GBP`)**, **Nepal (`NPR`)**, **India (`INR`)**, **Singapore (`SGD`)**, **Japan (`JPY`)**, **UAE (`AED`)**, **Australia (`AUD`)**, **Brazil (`BRL`)**.
- Automatically adapts exchange endpoints (avoiding geo-blocks), converts prices & paper balance to local currency, formats chart/log clocks in regional timezone, displays active global trading sessions (*Sydney, Tokyo, London, New York*), and includes a live **Check Feed** latency tester.

---

## 4. Database Schema & Migrations (PostgreSQL 18 + Prisma)

Database URL: `postgresql://postgres:123@127.0.0.1:55432/realtime_monitoring_db`

```mermaid
erDiagram
    User ||--o{ PaperAccount : owns
    User ||--o{ PaperTrade : executes
    User ||--o{ BotSetting : configures
    User ||--o{ ExchangeAccount : links
    User ||--o{ PriceAlert : sets
    User ||--o{ ChartDrawing : draws
    User ||--o{ PineScript : authors
    User ||--o{ BacktestRun : runs
    User ||--o{ TradingIdea : publishes
    User ||--o{ IdeaComment : writes
    User ||--o{ AiAnalysisLog : requests

    Symbol ||--o{ Candle : records
    Symbol ||--o{ Indicator : computes
    Symbol ||--o{ Signal : generates
    Symbol ||--o{ PaperTrade : traded_on
    Symbol ||--o{ MarketSnapshot : tracks
    Symbol ||--o{ PriceAlert : monitors
    Symbol ||--o{ ChartDrawing : overlays
    Symbol ||--o{ TradingIdea : discusses

    Candle ||--o{ Indicator : produces
    Signal ||--o{ PaperTrade : triggers
    Signal ||--o{ AiAnalysisLog : explained_by
    PaperAccount ||--o{ PaperTrade : funds
    PineScript ||--o{ BacktestRun : evaluated_in
    TradingIdea ||--o{ IdeaComment : has
```

### Applied Migrations (6 Total)
1. `20260602165848_init` — Core tables (`User`, `Symbol`, `Candle`, `Indicator`, `Signal`, `PaperTrade`, `AiAnalysisLog`, `BotSetting`)
2. `20260602171000_platform_features` — `PaperAccount`, `ExchangeAccount`, Bollinger/ATR/Volume indicators, Signal confidence & position sizing
3. `20261210141500_add_user_level` — Numeric RBAC `User.level` (`0–5`)
4. `20261210160500_add_bot_region` — Regional preference `BotSetting.region`
5. `20261210163000_tradingview_live_platform` — `MarketSnapshot`, `PriceAlert`, `ChartDrawing`, `PineScript`, `BacktestRun`, `TradingIdea`, `IdeaComment`
6. `20261210171500_add_bot_alert_rules` — JSONB `entryRules`, `exitRules`, `alertChannels` on `BotSetting`

### Modular Live Seeders (`cd backend && npm run seed`)
Located in [seed.js](file:///home/kali/Documents/Project/project/CandleMind-v1/realtime-trading-boot-system/backend/prisma/seed.js) and `backend/prisma/seeders/` — **zero static fake market data**:
- Seeds all 6 user levels + starting `PaperAccount` balances, 5 active symbols, and regional `BotSetting` profiles, then pulls **real live Binance candles** and computes genuine indicators & signals.

---

## 5. API & Socket.IO Quick Reference

### REST API Groups (`http://localhost:5000`)
| Prefix | Key Endpoints | Auth / Level |
| :--- | :--- | :--- |
| `/api/auth` | `POST /register`, `POST /login`, `GET /me` | Public / Auth |
| `/api/markets` | `GET /symbols`, `GET /options`, `GET /regions`, `POST /test-region`, `GET /candles`, `GET /history` | Public |
| `/api/signals` | `GET /`, `POST /:id/analyze` | Optional Auth |
| `/api/paper-trades` | `GET /`, `POST /`, `POST /:id/close`, `GET /journal`, `GET /account` | Optional Auth (Write: Level ≥ 1) |
| `/api/settings` | `GET /`, `PUT /`, `GET /bot-rules`, `PUT /bot-rules`, `POST /test-alert` | Optional Auth (Write: Level ≥ 1) |
| `/api/analytics` | `GET /summary` | Optional Auth |
| `/api/backtest` | `POST /run` | Optional Auth |
| `/api/ai` | `GET /status`, `POST /chat`, `POST /market-brief`, `POST /trade-coach`, `POST /backtest-review`, `POST /pine-script`, `POST /ideas/:id/critique`, `POST /key` (L4+), `GET /logs` | Optional Auth / Admin L4+ |
| `/api/tradingview` | `/screener`, `/screener/refresh`, `/screener/history`, `/alerts`, `/drawings`, `/pine-scripts`, `/pine-scripts/backtest`, `/backtest-runs`, `/brokers`, `/ideas`, `/ideas/:id/like`, `/ideas/:id/comments` | Optional Auth / Auth (Write: Level ≥ 1) |
| `/api/admin` | `GET /overview`, `GET /users`, `PATCH /users/:id/role`, `GET /paper-trades`, `GET /bot-settings` | Level ≥ 3 (Role edits: Level ≥ 4) |

### Socket.IO Real-Time Events
- **Server → Client:** `market:price`, `market:candle`, `signal:new`, `paperTrade:update`, `screener:update`, `bot:tradeAlert`, `alert:triggered`, `alert:new`, `bot:status`
- **Client → Server:** `subscribe:symbol`, `unsubscribe:symbol`, `paperTrade:open`, `paperTrade:close`

---

## 6. Product Roadmap (Editable Checklist for Future Updates)

> Use the checkboxes below (`[x]` done · `[ ]` planned) to track your upgrades as you evolve CandleMind.

### Phase 1 — Core Foundation & Live Platform *(Completed)*
- [x] Real-time Binance WebSocket + REST candle ingestion & continuous PostgreSQL persistence
- [x] Technical indicators engine (EMA 20/50/200, RSI 14, MACD, ATR 14, Bollinger Bands, Volume Average)
- [x] JWT authentication & 6-tier Role-Based Access Control (Levels 0–5) + Admin Panel
- [x] Full-screen edge-to-edge trading terminal UI (Sidebar + Slim TopBar + Docked Right Rail)
- [x] 11 World Regions with automatic regional exchange routing, currency conversion & session clocks

### Phase 2 — TradingView Ecosystem, AI & Real-Time Alerts *(Completed)*
- [x] Dual-engine Interactive Chart (CandleMind Live DB Chart + Official TradingView Pro Widget + Saved Price Levels)
- [x] Google Gemini AI Copilot (`@google/genai` Interactions API) with stateful chat & dynamic Buy/Sell execution bar
- [x] Pine Script v5 Studio & Live-DB Strategy Backtester + Gemini Pine Script generator
- [x] Live Crypto Screener + Historical `MarketSnapshot` archive + TradingView Economic Calendar & News
- [x] Multi-rule Buy / Sell / Exit Alert Engine (including Trailing Stop & RSI Extreme Exit) + Custom MP3 Sound + Enable/Disable toggles
- [x] Community Trading Ideas feed (likes, comments, AI critique) & AES-256 encrypted Broker Hub

### Phase 3 — Next High-Value Upgrades *(Recommended Next)*
- [ ] **Dynamic Symbol Management:** Allow Admins (`Level 4+`) to add/remove any Binance trading pair (e.g., `DOGEUSDT`, `ADAUSDT`, `AVAXUSDT`, `LINKUSDT`) directly from the Admin Panel without editing code
- [ ] **Multi-Timeframe Confluence Confirmation:** Require higher-timeframe (`15m`/`1h`) trend alignment before firing `1m`/`5m` BUY/SELL alerts
- [ ] **Interactive On-Chart Trendlines & Fibonacci Tools:** Click-to-place two-point trendlines and Fib retracements directly on the Live DB Chart canvas
- [ ] **Automated Portfolio Analytics Charts:** Equity curve chart, daily P/L bar chart, and drawdown curve on the **Performance** page + CSV/PDF Trade Journal export
- [ ] **Historical Data Retention & Archival Policy:** Scheduled rollup job to compress old `1m` candles/snapshots or export monthly Parquet/CSV archives for long-term ML market study

### Phase 4 — Production Hardening & Scale *(Before Public Launch)*
- [ ] **Security Hygiene:** Remove `.env` from git tracking (`.gitignore` + `.env.example`), rotate `JWT_SECRET` & `GEMINI_API_KEY`, enforce rate limiting (`express-rate-limit`) and Helmet headers
- [ ] **Redis Pub/Sub & Caching:** Cache hot klines/screener data and allow horizontal scaling of Socket.IO across multiple Node workers
- [ ] **External Notifications:** Telegram Bot, Discord Webhook, WhatsApp, and Email delivery channels for Buy/Sell/Exit alerts when browser is closed
- [ ] **Automated Testing & CI/CD:** Unit tests for indicator/risk/backtest math, Playwright E2E UI tests, Docker Compose deployment (PostgreSQL + Redis + Backend + Nginx Frontend)

### Phase 5 — Controlled Real-Money Execution *(Strict Safety Gate)*
> [!CAUTION]
> Keep the platform **paper-trading-only** until every safety item below is built and verified on Binance Testnet.
- [ ] Binance Testnet real order placement & order status reconciliation (Market / Limit / OCO Stop-Loss + Take-Profit)
- [ ] Mandatory 2-step manual trade confirmation + global **Emergency Kill Switch**
- [ ] Hard risk guardrails: max daily loss limit, max open positions cap, max slippage check, immutable `TradeAuditLog`

---

## 7. Quick Operations Guide

```bash
# 1. Start local PostgreSQL 18 (.postgres on port 55432)
/usr/lib/postgresql/18/bin/pg_ctl -D .postgres -l .postgres/server.log -o "-p 55432 -k /tmp" start

# 2. Apply migrations & run live seeder
cd backend
npx prisma migrate deploy
npm run seed

# 3. Start Backend (http://localhost:5000)
npm run dev

# 4. Start Frontend (http://localhost:5173)
cd ../frontend
npm run dev
```
