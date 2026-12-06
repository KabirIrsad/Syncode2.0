// One Redis connection per service (ioredis). Redis is optional: while it is down,
// rate limits are counted in memory and ioredis keeps reconnecting in the background.

import Redis from "ioredis";
import env from "../config/env.js";

const LOG = `[${env.serviceName}]`;
let client = null;
let warnedDown = false;

// Lua scripts, added to the client as custom commands (run with EVALSHA).
const scripts = new Map();

export const isRedisReady = () => client?.status === "ready";
export const getRedis = () => client;

// Registers a Lua script; call it at import time.
export const defineScript = (name, lua, numberOfKeys = 1) => {
  scripts.set(name, { lua, numberOfKeys });
  client?.defineCommand(name, { lua, numberOfKeys });
};

// Runs a script registered with defineScript(): runScript("hit", [key], [arg1, ...]).
export const runScript = (name, keys = [], args = []) => client[name](...keys, ...args.map(String));

export const connectRedis = () => {
  if (!env.redisUrl) {
    console.warn(`${LOG} REDIS_URL is not set: rate limits are counted in memory.`);
    return;
  }

  client = new Redis(env.redisUrl, {
    connectTimeout: 2000,
    // Fail fast instead of queueing commands while disconnected (the caller falls back).
    enableOfflineQueue: false,
    maxRetriesPerRequest: 0,
    // Keep trying to reconnect forever: 250 ms, 500 ms, ... up to every 5 s.
    retryStrategy: (times) => Math.min(250 * times, 5000),
  });

  for (const [name, definition] of scripts) client.defineCommand(name, definition);

  client.on("ready", () => {
    warnedDown = false;
    console.log(`${LOG} Connected to Redis`);
  });
  // Errors repeat on every reconnect attempt: log only the first one of each outage.
  client.on("error", (error) => {
    if (!warnedDown) {
      warnedDown = true;
      console.warn(`${LOG} Redis unavailable (${error.message || error.code}). Counting rate limits in memory until it is back.`);
    }
  });
};

export const closeRedis = async () => {
  if (!client) return;
  try {
    await client.quit();
  } catch {
    client.disconnect(); // ignore errors while shutting down
  }
};
