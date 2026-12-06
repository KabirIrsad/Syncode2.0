import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import http from "http";
import mongoose from "mongoose";
import connectToMongoDB from "./config/db.js";
import env from "./config/env.js";
import { generalLimiter } from "./middlewares/rateLimiters.js";
import roomRoutes from "./routes/room.routes.js";
import { closeRedis, connectRedis } from "./redis/client.js";
import { flushAllRooms } from "./services/roomState.service.js";
import { initSocket } from "./socket/index.js";

const app = express();
const server = http.createServer(app);

if (process.env.TRUST_PROXY) app.set("trust proxy", Number(process.env.TRUST_PROXY) || 1);
app.set("allowedOrigins", env.clientUrls);

app.use(helmet());
app.use(cors({ origin: env.clientUrls, credentials: true }));
app.use(express.json({ limit: "200kb" }));
app.use(cookieParser());

app.get("/health", (req, res) => {
  const dbConnected = mongoose.connection.readyState === 1;
  res.status(dbConnected ? 200 : 503).json({
    status: dbConnected ? "ok" : "degraded",
    service: "collaboration-service",
    database: dbConnected ? "connected" : "disconnected",
    uptime: Math.round(process.uptime()),
  });
});

app.use("/api/rooms", generalLimiter, roomRoutes);

app.use((req, res) => res.status(404).json({ error: "Route not found" }));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.type === "entity.parse.failed") return res.status(400).json({ error: "Invalid JSON body" });
  if (err.type === "entity.too.large") return res.status(413).json({ error: "Request body too large" });
  console.error("[collaboration-service] Unhandled error:", err.message);
  return res.status(500).json({ error: "Internal server error" });
});

initSocket(server);

// Save unsaved code and whiteboards before the process exits (e.g. `docker compose down`).
const shutdown = async (signal) => {
  console.log(`[collaboration-service] ${signal} received, saving rooms...`);
  try {
    await flushAllRooms();
    await Promise.allSettled([closeRedis(), mongoose.connection.close()]);
  } catch (error) {
    console.error("[collaboration-service] Error during shutdown:", error.message);
  }
  process.exit(0);
};
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

const start = async () => {
  try {
    connectRedis(); // in the background: the service also works without Redis
    await connectToMongoDB();
    server.listen(env.port, () => console.log(`[collaboration-service] Listening on port ${env.port}`));
  } catch (error) {
    console.error("[collaboration-service] Failed to start:", error.message);
    process.exit(1);
  }
};

start();
