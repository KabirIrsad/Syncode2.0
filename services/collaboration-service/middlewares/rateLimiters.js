import rateLimit from "express-rate-limit";
import { RedisRateLimitStore } from "../redis/rateLimitStore.js";

// Counts per client IP in Redis ("rl:collab:general:<ip>"), shared by every copy of
// this service. Running code is limited by the execution service.
export const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 1000,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  store: new RedisRateLimitStore("rl:collab:general:"),
  message: { error: "Too many requests. Please slow down." },
});
