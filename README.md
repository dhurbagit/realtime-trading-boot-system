# Real-Time Trading Tracking Bot Web App

First version of a paper-trading market monitor built with React, Vite, Node.js, Express, Socket.IO, PostgreSQL, Prisma, TradingView Lightweight Charts, and the Binance public kline WebSocket stream.

This version does not place real exchange orders. It only tracks live market data, stores candles/signals, generates simple BUY/SELL/HOLD signals, and supports demo paper trades.

## Project Structure

```text
backend/
  src/
  prisma/
frontend/
  src/
```

The original brief named the outer folder `trading-monitor-bot/`. In this workspace, the repository root is already the project folder, so `backend/` and `frontend/` are directly under the root.

## Backend Setup

```bash
cd backend
npm install
```

Update `backend/.env` with your PostgreSQL credentials:

```env
PORT=5000
DATABASE_URL="postgresql://postgres:password@localhost:5432/trading_bot_db"
CLIENT_URL="http://localhost:5173"
```

Create the database if it does not exist, then run Prisma:

```bash
npx prisma generate
npx prisma migrate dev --name init
npm run dev
```

The backend runs at:

```text
http://localhost:5000
```

Health check:

```bash
curl http://localhost:5000/
```

Expected response:

```text
Realtime Trading Bot Backend Running
```

## Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

The frontend runs at:

```text
http://localhost:5173
```

## First Version Features

- Live BTCUSDT price from Binance `btcusdt@kline_1m`
- Real-time candle updates over Socket.IO
- Candlestick chart using TradingView Lightweight Charts
- EMA20, EMA50, EMA200, and RSI14 calculations
- BUY / SELL / HOLD signal generation
- Risk values for stop loss, take profit, and 2:1 risk reward
- Stored candles, indicators, signals, and paper trades through Prisma
- Demo paper trade open/close flow
- AI analysis placeholder only
- No real-money trading execution
