const { Server } = require("socket.io");
const { registerMarketSocket } = require("../sockets/market.socket");

const allowedOrigins = [
  process.env.CLIENT_URL || "http://localhost:5173",
  "http://127.0.0.1:5173"
];

function setupSocket(server) {
  const io = new Server(server, {
    cors: {
      origin: allowedOrigins,
      methods: ["GET", "POST"]
    }
  });

  io.on("connection", (socket) => {
    registerMarketSocket(io, socket);
  });

  return io;
}

module.exports = { setupSocket };
