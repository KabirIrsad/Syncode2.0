// Syncode gateway: the single entry point.
//
//   /api/auth/...   -> auth-service
//   /api/execute    -> execution-service
//   /api/...        -> collaboration-service
//   /socket.io/...  -> collaboration-service (also WebSocket)
//   everything else -> the website (React build in ./public)

import compression from "compression";
import express from "express";
import { createProxyMiddleware } from "http-proxy-middleware";

const PORT = process.env.PORT || 8080;
const AUTH = process.env.AUTH_SERVICE_URL || "http://auth-service:5001";
const COLLABORATION = process.env.COLLABORATION_SERVICE_URL || "http://collaboration-service:5002";
const EXECUTION = process.env.EXECUTION_SERVICE_URL || "http://execution-service:5003";
const PUBLIC_DIR = new URL("./public/", import.meta.url).pathname;

// When a service is down or restarting.
const onError = (error, req, res) => {
  if (!res.writeHead) return res.destroy(); // a WebSocket connection
  if (!res.headersSent) res.writeHead(502, { "content-type": "application/json" });
  res.end(JSON.stringify({ error: "This part of Syncode is unavailable. Please try again in a moment." }));
};

// "xfwd" adds the visitor's IP to X-Forwarded-For for the services' rate limits.
const forward = (pathFilter, target, options = {}) =>
  createProxyMiddleware({
    pathFilter,
    target,
    xfwd: true,
    on: { error: onError },
    ...options,
  });

const socketProxy = forward("/socket.io", COLLABORATION, { ws: true });

const app = express();
app.disable("x-powered-by");
app.use(compression());

app.get("/gateway-health", (req, res) => res.send("ok"));

// API and live connections (most specific path first).
app.use(forward("/api/auth", AUTH));
app.use(forward("/api/execute", EXECUTION));
app.use(forward("/api", COLLABORATION));
app.use(socketProxy);

// Website: hashed files in /assets never change, so browsers may keep them for a year.
app.use("/assets", express.static(`${PUBLIC_DIR}/assets`, { immutable: true, maxAge: "1y", fallthrough: false }));
app.use(express.static(PUBLIC_DIR));
// Any other page (e.g. /room/abcd-efgh-jkmn) is handled by React.
app.get("*", (req, res) => res.sendFile(`${PUBLIC_DIR}/index.html`));

const server = app.listen(PORT, () => console.log(`[gateway] Listening on port ${PORT}`));
server.on("upgrade", socketProxy.upgrade); // WebSocket connections

process.on("SIGTERM", () => process.exit(0));
