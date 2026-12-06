import dotenv from "dotenv";

// Load variables from a local .env file when running outside Docker.
dotenv.config();

const env = {
  serviceName: "execution-service",
  nodeEnv: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT) || 5003,

  // Must be the same secret the auth service uses to sign tokens.
  jwtSecret: process.env.JWT_SECRET,

  // Shared rate-limit counters. Optional: without Redis the limits are counted in memory.
  redisUrl: process.env.REDIS_URL || "",

  // Limits per user.
  runsPerMinute: Number(process.env.RUNS_PER_MINUTE) || 10,
  maxConcurrentRuns: Number(process.env.MAX_CONCURRENT_RUNS) || 2,

  // Code runner: onlinecompiler.io (https://onlinecompiler.io/docs). Keep the key in .env only.
  onlineCompilerApiUrl: (process.env.ONLINECOMPILER_API_URL || "https://api.onlinecompiler.io").replace(/\/$/, ""),
  onlineCompilerApiKey: (process.env.ONLINECOMPILER_API_KEY || "").replace(/^Bearer\s+/i, "").trim(),
};

if (!env.jwtSecret || env.jwtSecret.length < 32) {
  console.error("JWT_SECRET is missing or shorter than 32 characters. Set it in your .env file.");
  process.exit(1);
}

if (!env.onlineCompilerApiKey) {
  console.warn("ONLINECOMPILER_API_KEY is not set: the Run button will report that code execution is not configured.");
}

export default env;
