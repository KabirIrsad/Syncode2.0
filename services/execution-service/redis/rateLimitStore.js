// Rate-limit counters in Redis. Each counter is a key that expires with its window;
// INCR and the expiry run in one atomic Lua script. If Redis is down (or slower than
// COMMAND_TIMEOUT_MS) the counter is kept in memory instead.

import { defineScript, getRedis, isRedisReady, runScript } from "./client.js";

const COMMAND_TIMEOUT_MS = 500;

const HIT_SCRIPT = `
local count = redis.call('INCR', KEYS[1])
local ttl = redis.call('PTTL', KEYS[1])
if count == 1 or ttl < 0 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end
return { count, ttl }
`;
defineScript("rateLimitHit", HIT_SCRIPT);

const withTimeout = (promise) =>
  Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error("Redis timeout")), COMMAND_TIMEOUT_MS).unref()),
  ]);

// ---------- in-memory fallback ----------
const memory = new Map(); // key -> { count, resetAt }

const memoryHit = (key, windowMs) => {
  const now = Date.now();
  let entry = memory.get(key);
  if (!entry || entry.resetAt <= now) {
    entry = { count: 0, resetAt: now + windowMs };
    memory.set(key, entry);
  }
  entry.count += 1;
  return { count: entry.count, resetTime: new Date(entry.resetAt) };
};

// Drop expired in-memory counters once a minute.
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of memory) if (entry.resetAt <= now) memory.delete(key);
}, 60 * 1000).unref();

// ---------- public helpers ----------

// Counts one hit on `key` within a window of `windowMs`. Returns { count, resetTime }.
export const hit = async (key, windowMs) => {
  if (isRedisReady()) {
    try {
      const [count, ttl] = await withTimeout(runScript("rateLimitHit", [key], [windowMs]));
      return { count: Number(count), resetTime: new Date(Date.now() + Number(ttl)) };
    } catch {
      // fall through to memory
    }
  }
  return memoryHit(key, windowMs);
};

// Takes one hit back (used by express-rate-limit when it is told to skip a request).
export const unhit = async (key) => {
  if (isRedisReady()) {
    try {
      await withTimeout(getRedis().decr(key));
      return;
    } catch {
      // fall through to memory
    }
  }
  const entry = memory.get(key);
  if (entry && entry.count > 0) entry.count -= 1;
};

export const resetCounter = async (key) => {
  memory.delete(key);
  if (isRedisReady()) await withTimeout(getRedis().del(key)).catch(() => {});
};

// A store for express-rate-limit that keeps its counts in Redis.
// Each limiter needs its own store with its own prefix.
export class RedisRateLimitStore {
  constructor(prefix) {
    this.prefix = prefix;
    this.localKeys = false; // counts are shared between processes
  }

  init(options) {
    this.windowMs = options.windowMs;
  }

  async increment(key) {
    const { count, resetTime } = await hit(this.prefix + key, this.windowMs);
    return { totalHits: count, resetTime };
  }

  async decrement(key) {
    await unhit(this.prefix + key);
  }

  async resetKey(key) {
    await resetCounter(this.prefix + key);
  }
}
