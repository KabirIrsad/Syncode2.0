import crypto from "crypto";
import env from "../config/env.js";

export const OTP_LENGTH = 6;
export const OTP_EXPIRY_MS = 5 * 60 * 1000; // 5 minutes
export const OTP_RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds
export const OTP_MAX_ATTEMPTS = 5;

// crypto.randomInt is cryptographically secure (unlike Math.random).
export const generateOTP = () => {
  return crypto.randomInt(0, 10 ** OTP_LENGTH).toString().padStart(OTP_LENGTH, "0");
};

// We use an HMAC keyed with the server secret, so a leaked database
// alone is not enough to brute-force the six-digit codes offline.
export const hashOTP = (email, otp) => {
  return crypto.createHmac("sha256", env.jwtSecret).update(`${email}:${otp}`).digest("hex");
};

// Constant-time comparison to avoid timing attacks.
export const isOTPMatch = (email, otp, hashedOTP) => {
  const candidate = Buffer.from(hashOTP(email, otp), "hex");
  const stored = Buffer.from(hashedOTP, "hex");
  return candidate.length === stored.length && crypto.timingSafeEqual(candidate, stored);
};
