# Real-Time Trading Tracking Bot Web App Documentation

## 1. Project Purpose

This web app is a real-time crypto market tracking and paper-trading system.

The first version is designed to:

- Track live BTCUSDT market data from Binance.
- Show live price updates.
- Show real-time candlestick chart updates.
- Calculate basic technical indicators.
- Generate simple BUY / SELL / HOLD signals.
- Store candles, indicators, signals, and paper trades in PostgreSQL.
- Let users open and close demo paper trades.
- Keep real-money trading disabled until the system is tested.

This app is not a real trading bot yet. It does not place real orders on Binance or any other exchange.

## 2. Current Tech Stack

### Frontend

- React
- Vite
- Socket.IO Client
- Axios
- TradingView Lightweight Charts

### Backend

- Node.js
- Express
- Socket.IO
- Prisma ORM
- PostgreSQL
- Binance public WebSocket kline stream

### Database

- PostgreSQL
- Prisma schema and migrations

Current local database URL:

```env
DATABASE_URL="postgresql://postgres@127.0.0.1:55432/realtime_monitoring_db"
```

## 3. Current Folder Structure

```text
backend/
  prisma/
    schema.prisma
    migrations/
  src/
    config/
    controllers/
    jobs/
    routes/
    services/
    sockets/
    utils/

frontend/
  src/
    api/
    components/
    pages/
    sockets/
```

## 4. What The App Does Now

### 4.1 Live Market Tracking

The backend connects to the Binance public kline WebSocket stream:

```text
btcusdt@kline_1m
```

When Binance sends candle data, the backend:

- Normalizes the candle data.
- Emits live price updates to the frontend.
- Emits candle updates to the frontend.
- Stores closed candles in PostgreSQL.
- Calculates indicators when a candle closes.
- Generates a signal when a candle closes.

### 4.2 Realtime Socket Events

The backend emits these events:

```text
market:price
market:candle
signal:new
paperTrade:update
bot:status
```

The frontend emits these events:

```text
subscribe:symbol
unsubscribe:symbol
paperTrade:open
paperTrade:close
```

### 4.3 Candlestick Chart

The frontend uses TradingView Lightweight Charts to show BTCUSDT 1-minute candles.

The chart updates in real time from the `market:candle` Socket.IO event.

### 4.4 Indicators

The backend currently calculates:

- EMA 20
- EMA 50
- EMA 200
- RSI 14

The database schema also has fields for MACD, but MACD calculation is not implemented yet.

### 4.5 Signal Generation

Signals are generated after a closed candle.

BUY condition:

```text
close price > EMA20
EMA20 > EMA50
RSI between 40 and 70
```

SELL condition:

```text
close price < EMA20
EMA20 < EMA50
RSI between 30 and 60
```

Otherwise:

```text
HOLD
```

### 4.6 Risk Management

For BUY signals:

- Entry price is current close.
- Stop loss is based on recent low.
- Take profit is entry price plus 2 times risk.
- Risk reward is 2.

For SELL signals:

- Entry price is current close.
- Stop loss is based on recent high.
- Take profit is entry price minus 2 times risk.
- Risk reward is 2.

### 4.7 Paper Trading

The app supports demo trading only.

Users can:

- Open a demo trade from a BUY or SELL signal.
- Close an open demo trade.
- Store paper trades in PostgreSQL.
- Track profit/loss after closing a paper trade.

The app does not use real money and does not call Binance order APIs.

### 4.8 AI Analysis Placeholder

There is a placeholder service for AI signal explanation.

OpenAI API is not connected yet.

The current purpose is only to reserve a future place for explanations like:

- Why this signal appeared.
- What indicators supported it.
- What risk level it has.
- What market conditions could invalidate it.

## 5. Current Pages

### Dashboard

Shows:

- Live BTCUSDT price.
- Latest signal.
- Candlestick chart.
- Indicator panel.
- Paper trade panel.
- Live activity log.

### Market

Currently reuses the dashboard view.

Future use:

- Symbol selector.
- Interval selector.
- Market overview.
- Historical candles.

### Signals

Shows latest stored signals from the backend.

### Paper Trading

Shows stored paper trades.

### Settings

Shows first-version configuration:

- Symbol: BTCUSDT
- Interval: 1m
- Trading mode: paper trading only
- AI analysis: placeholder only

## 6. API Routes

### Health

```http
GET /
```

Returns:

```text
Realtime Trading Bot Backend Running
```

### Markets

```http
GET /api/markets/symbols
```

Returns active symbols or default symbols:

```text
BTCUSDT
ETHUSDT
```

```http
GET /api/markets/candles?symbol=BTCUSDT&interval=1m&limit=250
```

Returns stored candles from PostgreSQL.

### Signals

```http
GET /api/signals
```

Returns latest stored signals.

### Paper Trades

```http
GET /api/paper-trades
```

Returns latest paper trades.

```http
POST /api/paper-trades
```

Opens a paper trade from a signal.

```http
POST /api/paper-trades/:id/close
```

Closes a paper trade.

## 7. Database Models

The Prisma schema currently includes:

- User
- Symbol
- Candle
- Indicator
- Signal
- PaperTrade
- AiAnalysisLog
- BotSetting

The database already supports future expansion for:

- Users and authentication.
- Multiple symbols.
- Multiple intervals.
- AI analysis logs.
- Bot settings.

## 8. Current Limitations

The current app is a first version. Known limitations:

- Only BTCUSDT is streamed live.
- Only 1-minute interval is connected.
- No user authentication yet.
- No Redis cache yet.
- No real trading execution.
- No Binance account API integration.
- No OpenAI API integration yet.
- MACD fields exist, but MACD calculation is not implemented.
- No backtesting engine yet.
- No advanced trade journal yet.
- No admin/user roles in the UI yet.
- Paper trading is basic and does not yet auto-update trade status when stop loss or take profit is hit.

## 9. Recommended Next Development Steps

### Step 1: Improve Market Selection

Add:

- Symbol dropdown.
- Interval dropdown.
- Dynamic Binance stream subscription.
- Support for BTCUSDT, ETHUSDT, BNBUSDT, SOLUSDT, and more.

### Step 2: Improve Indicator System

Add:

- MACD
- Bollinger Bands
- ATR
- VWAP
- Volume analysis

### Step 3: Improve Signal Quality

Add:

- Signal confidence score.
- Trend filter.
- Volume confirmation.
- Multi-timeframe confirmation.
- Avoid generating duplicate signals every candle.

### Step 4: Improve Paper Trading

Add:

- Auto-close paper trades when stop loss or take profit is hit.
- Paper account balance.
- Position sizing based on risk percentage.
- Trade history report.
- Win/loss statistics.

### Step 5: Add Backtesting

Add a backtesting module that can:

- Load historical candles.
- Run the signal strategy on old data.
- Calculate win rate.
- Calculate drawdown.
- Calculate profit/loss.
- Compare strategies.

### Step 6: Add Authentication

Add:

- Register/login.
- JWT authentication.
- Protected routes.
- User-specific settings.
- User-specific paper trades.

### Step 7: Add AI Signal Explanation

Add OpenAI only for explanation, not trade execution.

Possible AI output:

- Signal summary.
- Indicator explanation.
- Risk warning.
- Market context.
- Beginner-friendly explanation.

### Step 8: Add Real Trading Later

Only after enough testing:

- Add encrypted exchange API keys.
- Add manual-confirm trading.
- Add strict risk limits.
- Add kill switch.
- Add audit logs.
- Add maximum daily loss.
- Add maximum open trades.

Do not add direct auto-buy or auto-sell before testing and safety controls.

## 10. How To Run The Project

### Start Local PostgreSQL

The current local PostgreSQL server was created inside:

```text
.postgres/
```

Start it with:

```bash
/usr/lib/postgresql/18/bin/pg_ctl -D .postgres -l .postgres/server.log -o "-p 55432 -k /tmp" start
```

Stop it with:

```bash
/usr/lib/postgresql/18/bin/pg_ctl -D .postgres stop
```

### Start Backend

```bash
cd backend
npm run dev
```

Backend URL:

```text
http://localhost:5000
```

### Start Frontend

```bash
cd frontend
npm run dev
```

Frontend URL:

```text
http://localhost:5173
```

## 11. Important Safety Rule

This app must remain paper-trading-first.

Do not add real trading execution until:

- Strategy is tested.
- Paper trading works reliably.
- Risk controls are implemented.
- User confirmation is added.
- API keys are encrypted.
- Kill switch exists.
- Trade logs and audit logs are stored.

