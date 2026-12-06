import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import mongoose from "mongoose";
import connectToMongoDB from "./config/db.js";
import env from "./config/env.js";
import { generalLimiter } from "./middlewares/rateLimiters.js";
import authRoutes from "./routes/auth.routes.js";
import { closeEmailQueue, getEmailQueueStatus, startEmailQueue } from "./queue/emailQueue.js";
import { closeEmailWorker, startEmailWorker } from "./queue/emailWorker.js";
import { closeRedis, connectRedis } from "./redis/client.js";
import { verifyMailer } from "./utils/mailer.js";

const app = express();

if (process.env.TRUST_PROXY) app.set("trust proxy", Number(process.env.TRUST_PROXY) || 1);

app.use(helmet());
app.use(cors({ origin: env.clientUrls, credentials: true }));
app.use(express.json({ limit: "20kb" }));
app.use(cookieParser());

app.get("/health", async (req, res) => {
  const dbConnected = mongoose.connection.readyState === 1;
  res.status(dbConnected ? 200 : 503).json({
    status: dbConnected ? "ok" : "degraded",
    service: "auth-service",
    database: dbConnected ? "connected" : "disconnected",
    emailQueue: await getEmailQueueStatus(),
    uptime: Math.round(process.uptime()),
  });
});

app.use("/api/auth", generalLimiter, authRoutes);

app.use((req, res) => res.status(404).json({ error: "Route not found" }));

// Handles malformed JSON bodies and other unexpected errors.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.type === "entity.parse.failed") return res.status(400).json({ error: "Invalid JSON body" });
  if (err.type === "entity.too.large") return res.status(413).json({ error: "Request body too large" });
  console.error("[auth-service] Unhandled error:", err.message);
  return res.status(500).json({ error: "Internal server error" });
});

const shutdown = async (signal) => {
  console.log(`[auth-service] ${signal} received, shutting down...`);
  await Promise.all([closeEmailWorker(), closeEmailQueue()]); // finish the emails being sent first
  await Promise.allSettled([closeRedis(), mongoose.connection.close()]);
  process.exit(0);
};
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

const start = async () => {
  try {
    connectRedis(); // in the background: the service also works without Redis
    startEmailQueue(); // sign-in emails are queued in Redis (BullMQ) when it is available
    startEmailWorker(); // ...and sent in the background by this worker
    await connectToMongoDB();
    await verifyMailer();
    app.listen(env.port, () => console.log(`[auth-service] Listening on port ${env.port}`));
  } catch (error) {
    console.error("[auth-service] Failed to start:", error.message);
    process.exit(1);
  }
};

start();
