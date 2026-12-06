import cookieParser from "cookie-parser";
import express from "express";
import helmet from "helmet";
import env from "./config/env.js";
import executeRoutes from "./routes/execute.routes.js";
import { closeRedis, connectRedis, isRedisReady } from "./redis/client.js";

// The execution service checks, limits and forwards code to the code runner
// (onlinecompiler.io). It stores nothing itself: limits live in Redis.
const app = express();

// Behind the gateway: trust one proxy so req.ip is the real client address.
if (process.env.TRUST_PROXY) app.set("trust proxy", Number(process.env.TRUST_PROXY) || 1);

app.use(helmet());
app.use(express.json({ limit: "200kb" }));
app.use(cookieParser());

// Redis is optional (limits fall back to memory), so it does not affect health.
app.get("/health", (req, res) => {
  res.status(200).json({
    status: "ok",
    service: "execution-service",
    codeRunner: env.onlineCompilerApiKey ? "onlinecompiler.io" : "not configured (ONLINECOMPILER_API_KEY missing)",
    redis: isRedisReady() ? "connected" : "unavailable (limits in memory)",
    uptime: Math.round(process.uptime()),
  });
});

app.use("/api/execute", executeRoutes);

app.use((req, res) => res.status(404).json({ error: "Route not found" }));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.type === "entity.parse.failed") return res.status(400).json({ error: "Invalid JSON body" });
  if (err.type === "entity.too.large") return res.status(413).json({ error: "Request body too large" });
  console.error("[execution-service] Unhandled error:", err.message);
  return res.status(500).json({ error: "Internal server error" });
});

const server = app.listen(env.port, () => {
  console.log(`[execution-service] Listening on port ${env.port} (code runner: onlinecompiler.io)`);
});
connectRedis(); // in the background: the service also works without Redis

const shutdown = async (signal) => {
  console.log(`[execution-service] ${signal} received, shutting down...`);
  server.close();
  await closeRedis();
  process.exit(0);
};
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
