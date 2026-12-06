// Limits on running code, per user:
//   1. runsPerMinute    - Redis key "rl:exec:run:<userId>", deleted after 1 minute
//   2. maxConcurrentRuns - Redis key "exec:active:<userId>", +1 when a run starts,
//                          -1 when it ends (with a 60 s safety expiry)
// Both fall back to counting in memory while Redis is unavailable.

import rateLimit from "express-rate-limit";
import env from "../config/env.js";
import { defineScript, isRedisReady, runScript } from "../redis/client.js";
import { RedisRateLimitStore } from "../redis/rateLimitStore.js";

export const runsPerMinuteLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: env.runsPerMinute,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: (req) => req.user.id,
  store: new RedisRateLimitStore("rl:exec:run:"),
  message: { error: "You are running code too often. Please wait a minute and try again." },
});

// Longer than the slowest possible run, so a crashed run can never block a user for long.
const ACTIVE_RUN_TTL_MS = 60 * 1000;
const REDIS_TIMEOUT_MS = 500;

// Adds one active run unless the user is already at the limit (atomic).
const ACQUIRE_SCRIPT = `
local count = redis.call('INCR', KEYS[1])
redis.call('PEXPIRE', KEYS[1], ARGV[1])
if count > tonumber(ARGV[2]) then
  redis.call('DECR', KEYS[1])
  return 0
end
return 1
`;

// Removes one active run and deletes the key when it reaches zero.
const RELEASE_SCRIPT = `
local count = redis.call('DECR', KEYS[1])
if count <= 0 then redis.call('DEL', KEYS[1]) end
return count
`;

defineScript("acquireRunSlot", ACQUIRE_SCRIPT);
defineScript("releaseRunSlot", RELEASE_SCRIPT);

const withTimeout = (promise) =>
  Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error("Redis timeout")), REDIS_TIMEOUT_MS).unref()),
  ]);

const activeInMemory = new Map(); // userId -> number of runs in progress

// Returns a release() function, or null if the user already has too many runs in progress.
const acquireRunSlot = async (userId) => {
  const key = `exec:active:${userId}`;

  if (isRedisReady()) {
    try {
      const allowed = await withTimeout(
        runScript("acquireRunSlot", [key], [ACTIVE_RUN_TTL_MS, env.maxConcurrentRuns])
      );
      if (!Number(allowed)) return null;
      // Release in Redis even if Redis was slow; the safety expiry covers a failed release.
      return () => withTimeout(runScript("releaseRunSlot", [key])).catch(() => {});
    } catch {
      // fall back to memory below
    }
  }

  const active = activeInMemory.get(userId) || 0;
  if (active >= env.maxConcurrentRuns) return null;
  activeInMemory.set(userId, active + 1);
  return () => {
    const left = (activeInMemory.get(userId) || 1) - 1;
    if (left > 0) activeInMemory.set(userId, left);
    else activeInMemory.delete(userId);
  };
};

export const concurrentRunsLimiter = async (req, res, next) => {
  const release = await acquireRunSlot(req.user.id);
  if (!release) {
    return res.status(429).json({ error: "Your other code is still running. Please wait for it to finish." });
  }
  // Free the slot exactly once, whether the response finished or the browser went away.
  let released = false;
  const releaseOnce = () => {
    if (released) return;
    released = true;
    release();
  };
  res.on("finish", releaseOnce);
  res.on("close", releaseOnce);
  return next();
};
