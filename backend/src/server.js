require("dotenv").config();

const express = require("express");
const cors = require("cors");
const http = require("http");
const { setupSocket } = require("./config/socket");
const marketRoutes = require("./routes/market.routes");
const signalRoutes = require("./routes/signal.routes");
const paperTradeRoutes = require("./routes/paperTrade.routes");
const authRoutes = require("./routes/auth.routes");
const settingsRoutes = require("./routes/settings.routes");
const analyticsRoutes = require("./routes/analytics.routes");
const backtestRoutes = require("./routes/backtest.routes");
const adminRoutes = require("./routes/admin.routes");
const aiRoutes = require("./routes/ai.routes");
const tradingviewRoutes = require("./routes/tradingview.routes");
const brokerRoutes = require("./routes/broker.routes");
const { connectDatabase } = require("./config/db");
const { startLiveMarketSyncJob } = require("./jobs/liveMarketSync.job");
const { logger } = require("./utils/logger");

const app = express();
const server = http.createServer(app);
const io = setupSocket(server);
app.set("io", io);
const allowedOrigins = [
  process.env.CLIENT_URL || "http://localhost:5173",
  "http://127.0.0.1:5173"
];

app.use(cors({ origin: allowedOrigins }));
app.use(express.json());

app.get("/", (req, res) => {
  res.send("Realtime Trading Bot Backend Running");
});

app.use("/api/markets", marketRoutes);
app.use("/api/signals", signalRoutes);
app.use("/api/paper-trades", paperTradeRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/backtest", backtestRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/ai", aiRoutes);
app.use("/api/tradingview", tradingviewRoutes);
app.use("/api/brokers", brokerRoutes);

const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {
  logger.info(`Backend running on http://localhost:${PORT}`);
  connectDatabase();
  startLiveMarketSyncJob(io);
});
