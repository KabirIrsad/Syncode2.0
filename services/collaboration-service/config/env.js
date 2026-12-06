import dotenv from "dotenv";

// Load variables from a local .env file when running outside Docker.
dotenv.config();

const env = {
  serviceName: "collaboration-service",
  nodeEnv: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT) || 5002,
  mongoUri: process.env.MONGO_URI || "mongodb://localhost:27017/syncode_collab",

  // Must be the same secret the auth service uses to sign tokens.
  jwtSecret: process.env.JWT_SECRET,

  clientUrls: (process.env.CLIENT_URL || "http://localhost:5173")
    .split(",")
    .map((url) => url.trim())
    .filter(Boolean),

  // Shared rate-limit counters. Optional: without Redis the limits are counted in memory.
  redisUrl: process.env.REDIS_URL || "",
};

if (!env.jwtSecret || env.jwtSecret.length < 32) {
  console.error("JWT_SECRET is missing or shorter than 32 characters. Set it in your .env file.");
  process.exit(1);
}

export default env;
