import rateLimit from "express-rate-limit";
import { RedisRateLimitStore } from "../redis/rateLimitStore.js";

// Each limiter counts per client IP in its own Redis key, e.g. "rl:auth:login:203.0.113.7".
// Counts are shared by every copy of this service and survive restarts.
// (Behind the gateway, the client IP comes from X-Forwarded-For; see TRUST_PROXY.)
const limiter = (name, windowMinutes, limit, message) =>
  rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    store: new RedisRateLimitStore(`rl:auth:${name}:`),
    message: { error: message },
  });

// Every request that sends an email code (send-otp, register, forgot-password) shares this limit.
// The per-email 60s resend cooldown is enforced in the controller.
export const sendOtpLimiter = limiter("send-otp", 15, 10, "Too many code requests. Please try again in a few minutes.");
export const verifyOtpLimiter = limiter("verify", 15, 30, "Too many verification attempts. Please try again later.");
// Password guesses per IP. Each correct password still needs the emailed code.
export const loginLimiter = limiter("login", 15, 20, "Too many sign-in attempts. Please try again in a few minutes.");
export const googleLimiter = limiter("google", 15, 30, "Too many sign-in attempts. Please try again later.");
export const generalLimiter = limiter("general", 15, 500, "Too many requests. Please slow down.");
