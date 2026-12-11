const { openPaperTrade, closePaperTrade } = require("../services/paperTrade.service");
const { subscribeStream, unsubscribeStreamIfUnused, roomName } = require("../services/binance.service");
const { logger } = require("../utils/logger");

function registerMarketSocket(io, socket) {
  logger.info(`Socket connected: ${socket.id}`);
  socket.data.subscriptions = new Set();

  socket.on("subscribe:symbol", async ({ symbol = "BTCUSDT", interval = "1m", region = "GLOBAL" }) => {
    try {
      const normalizedSymbol = String(symbol).toUpperCase();
      const room = roomName(normalizedSymbol, interval);
      await subscribeStream(io, normalizedSymbol, interval, region);
      socket.join(room);
      socket.data.subscriptions.add(room);
      socket.emit("bot:status", { message: `Subscribed to ${room} (${String(region || "GLOBAL").toUpperCase()})` });
    } catch (error) {
      socket.emit("alert:new", { type: "ERROR", message: error.message });
    }
  });

  socket.on("unsubscribe:symbol", ({ symbol = "BTCUSDT", interval = "1m" }) => {
    const normalizedSymbol = String(symbol).toUpperCase();
    const room = roomName(normalizedSymbol, interval);
    socket.leave(room);
    socket.data.subscriptions.delete(room);
    unsubscribeStreamIfUnused(io, normalizedSymbol, interval);
    socket.emit("bot:status", { message: `Unsubscribed from ${room}` });
  });

  socket.on("paperTrade:open", async (payload) => {
    try {
      const trade = await openPaperTrade({ ...payload, userId: socket.data.user?.id || null });
      io.emit("paperTrade:update", trade);
    } catch (error) {
      socket.emit("bot:status", { message: error.message });
    }
  });

  socket.on("paperTrade:close", async (payload) => {
    try {
      const trade = await closePaperTrade(payload);
      io.emit("paperTrade:update", trade);
    } catch (error) {
      socket.emit("bot:status", { message: error.message });
    }
  });

  socket.on("disconnect", () => {
    socket.data.subscriptions.forEach((room) => {
      const [symbol, interval] = room.split(":");
      unsubscribeStreamIfUnused(io, symbol, interval);
    });
    logger.info(`Socket disconnected: ${socket.id}`);
  });
}

module.exports = { registerMarketSocket };
