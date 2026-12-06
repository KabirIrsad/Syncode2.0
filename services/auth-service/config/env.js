import dotenv from "dotenv";

// Load variables from a local .env file when running outside Docker.
// In Docker Compose the variables are injected by docker-compose.yml.
dotenv.config();

const toBoolean = (value, fallback = false) => {
  if (value === undefined || value === "") return fallback;
  return ["true", "1", "yes"].includes(String(value).toLowerCase());
};

const env = {
  serviceName: "auth-service",
  nodeEnv: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT) || 5001,
  mongoUri: process.env.MONGO_URI || "mongodb://localhost:27017/syncode_auth",

  // Shared with the collaboration service so it can verify the same tokens.
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "7d",

  // Comma separated list of frontend origins allowed to call this API.
  clientUrls: (process.env.CLIENT_URL || "http://localhost:5173")
    .split(",")
    .map((url) => url.trim())
    .filter(Boolean),

  cookieSecure: toBoolean(process.env.COOKIE_SECURE, false),
  cookieSameSite: process.env.COOKIE_SAMESITE || "lax",

  googleClientId: process.env.GOOGLE_CLIENT_ID || "",

  // Shared rate-limit counters. Optional: without Redis the limits are counted in memory.
  redisUrl: process.env.REDIS_URL || "",

  smtp: {
    host: process.env.SMTP_HOST || "",
    port: Number(process.env.SMTP_PORT) || 587,
    secure: toBoolean(process.env.SMTP_SECURE, false),
    user: process.env.SMTP_USER || "",
    pass: process.env.SMTP_PASS || "",
    from: process.env.MAIL_FROM || "Syncode <no-reply@syncode.local>",
  },

  // Development helper: print the OTP in the auth-service logs.
  // Refused when NODE_ENV=production.
  devLogOtp: toBoolean(process.env.DEV_LOG_OTP, false),
};

if (!env.jwtSecret || env.jwtSecret.length < 32) {
  console.error("JWT_SECRET is missing or shorter than 32 characters. Set it in your .env file.");
  process.exit(1);
}

if (env.devLogOtp && env.nodeEnv === "production") {
  console.warn("DEV_LOG_OTP is ignored because NODE_ENV=production.");
  env.devLogOtp = false;
}

export default env;
