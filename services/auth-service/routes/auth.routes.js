import express from "express";
import {
  forgotPassword,
  getAuthConfig,
  googleSignIn,
  login,
  logout,
  register,
  sendOTP,
  verifyOTP,
} from "../controllers/auth.controller.js";
import { getMe, updateProfile } from "../controllers/user.controller.js";
import requireAuth from "../middlewares/requireAuth.js";
import { googleLimiter, loginLimiter, sendOtpLimiter, verifyOtpLimiter } from "../middlewares/rateLimiters.js";

const router = express.Router();

router.get("/config", getAuthConfig);

// Email code only (passwordless)
router.post("/send-otp", sendOtpLimiter, sendOTP);
router.post("/verify-otp", verifyOtpLimiter, verifyOTP);

// Two-step sign-in: step 1 checks the password or Google account and emails a code,
// step 2 is /verify-otp with the challenge token.
router.post("/register", sendOtpLimiter, register);
router.post("/login", loginLimiter, login);
router.post("/forgot-password", sendOtpLimiter, forgotPassword);
router.post("/google", googleLimiter, googleSignIn);

router.post("/logout", logout);
router.get("/me", requireAuth, getMe);
router.put("/profile", requireAuth, updateProfile);

export default router;
