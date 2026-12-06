// Sign-in flows. The session (JWT in an HTTP-only cookie) is only created after an
// emailed 6-digit code has been entered:
//
//   Email code only:   send-otp            -> verify-otp
//   Password:          login / register    -> verify-otp (with challengeToken)
//   Google:            google              -> verify-otp (with challengeToken)
//   Forgot password:   forgot-password     -> verify-otp (with challengeToken + newPassword)
//
// Step 1 of the two-step flows returns { otpRequired: true, challengeToken }. The challenge
// token ties the code to the browser that did step 1, so a code can never complete a
// sign-in that someone else started.

import crypto from "crypto";
import env from "../config/env.js";
import Otp from "../models/otp.model.js";
import User from "../models/user.model.js";
import { addOTPEmail } from "../queue/emailQueue.js";
import { isMailerConfigured } from "../utils/mailer.js";
import {
  OTP_EXPIRY_MS,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_MS,
  generateOTP,
  hashOTP,
  isOTPMatch,
} from "../utils/otp.js";
import { hashPassword, isPasswordCorrect, validatePassword } from "../utils/password.js";
import {
  CHALLENGE_EXPIRES_IN_SECONDS,
  clearAuthCookie,
  setAuthCookie,
  signAuthToken,
  signChallengeToken,
  verifyChallengeToken,
} from "../utils/token.js";
import {
  normalizeEmail,
  usernameFromEmail,
  validateEmail,
  validateOTPFormat,
  validateUsername,
} from "../utils/validators.js";

// Google's library is large, so it is loaded on first use to keep memory low.
let googleClientPromise = null;
const getGoogleClient = () => {
  googleClientPromise ??= import("google-auth-library").then(({ OAuth2Client }) => new OAuth2Client());
  return googleClientPromise;
};

// How the user proved who they are, stored in the token as "amr".
const AMR_BY_PURPOSE = {
  login: ["otp"],
  register: ["pwd", "otp"],
  password: ["pwd", "otp"],
  reset: ["otp"],
  google: ["google", "otp"],
};

// An error type so helpers can return an HTTP status and message.
class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

const handleError = (res, error, where) => {
  if (error instanceof HttpError) return res.status(error.status).json({ error: error.message, ...error.extra });
  console.error(`[auth-service] ${where} error:`, error.message);
  return res.status(500).json({ error: "Internal server error" });
};

// Creates the session cookie and returns the user to the frontend.
const completeSignIn = async (res, user, { isNewUser, purpose }) => {
  user.lastLoginAt = new Date();
  await user.save();
  setAuthCookie(res, signAuthToken(user, AMR_BY_PURPOSE[purpose]));
  return res.status(200).json({ user: user.toPublicJSON(), isNewUser });
};

// ---------- sending codes ----------

const ensureEmailCanBeSent = () => {
  if (!isMailerConfigured() && !env.devLogOtp) {
    throw new HttpError(503, "Email codes are not configured on the server (SMTP settings missing).");
  }
};

// Only one code per email every 60 seconds, whatever it is for.
const ensureCooldownPassed = async (email) => {
  const existing = await Otp.findOne({ email }).select("createdAt");
  if (!existing) return;
  const elapsed = Date.now() - existing.createdAt.getTime();
  if (elapsed < OTP_RESEND_COOLDOWN_MS) {
    const retryAfter = Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsed) / 1000);
    throw new HttpError(429, `Please wait ${retryAfter}s before requesting a new code.`, { retryAfter });
  }
};

// Creates a new code (replacing any older one for this email) and emails it.
const issueCode = async (email, { purpose = "login", challengeId = null, data = {} } = {}) => {
  ensureEmailCanBeSent();
  await ensureCooldownPassed(email);

  const otp = generateOTP();
  await Otp.deleteMany({ email }); // only the newest code is valid
  await Otp.create({
    email,
    hashedOTP: hashOTP(email, otp),
    expiresAt: new Date(Date.now() + OTP_EXPIRY_MS),
    attempts: 0,
    purpose,
    challengeId,
    data,
  });

  if (isMailerConfigured()) {
    try {
      // Normally queued (BullMQ) and sent in the background; sent directly if Redis is down.
      await addOTPEmail(email, otp, OTP_EXPIRY_MS / 60000);
    } catch (mailError) {
      console.error("[auth-service] Failed to send OTP email:", mailError.message);
      await Otp.deleteMany({ email });
      throw new HttpError(502, "Could not send the email. Please try again later.");
    }
  }
  if (env.devLogOtp) console.log(`[auth-service] DEV_LOG_OTP: code for ${email} is ${otp}`);

  return {
    message: isMailerConfigured()
      ? "A 6-digit code has been sent to your email."
      : "Development mode: the code was printed in the auth-service logs.",
    expiresIn: OTP_EXPIRY_MS / 1000,
    resendAfter: OTP_RESEND_COOLDOWN_MS / 1000,
  };
};

// Step 1 of a two-step sign-in: email a code and hand out the challenge token.
const startChallenge = async (res, email, purpose, data = {}) => {
  const challengeId = crypto.randomUUID();
  const info = await issueCode(email, { purpose, challengeId, data });
  return res.status(200).json({
    otpRequired: true,
    challengeToken: signChallengeToken({ email, purpose, challengeId }),
    challengeExpiresIn: CHALLENGE_EXPIRES_IN_SECONDS,
    email,
    purpose,
    ...info,
  });
};

// ---------- checking codes ----------

// Counts the attempt and checks the code. The code must belong to the same purpose and
// challenge, so for example a sign-up code cannot be entered on the email-code screen.
const consumeCode = async (email, otp, { purpose, challengeId }) => {
  // Atomically count this attempt. Only a code that is unexpired and still
  // has attempts left can match, so parallel guesses cannot exceed the limit.
  const record = await Otp.findOneAndUpdate(
    { email, purpose, challengeId, expiresAt: { $gt: new Date() }, attempts: { $lt: OTP_MAX_ATTEMPTS } },
    { $inc: { attempts: 1 } },
    { new: true }
  );

  if (!record) {
    const locked = await Otp.findOne({ email, purpose, challengeId });
    if (locked && locked.attempts >= OTP_MAX_ATTEMPTS) {
      await Otp.deleteMany({ email });
      throw new HttpError(429, "Too many incorrect attempts. Please request a new code.");
    }
    throw new HttpError(400, "This code has expired or was not requested. Please request a new code.");
  }

  if (!isOTPMatch(email, otp, record.hashedOTP)) {
    const attemptsLeft = OTP_MAX_ATTEMPTS - record.attempts;
    if (attemptsLeft <= 0) {
      await Otp.deleteMany({ email });
      throw new HttpError(429, "Too many incorrect attempts. Please request a new code.");
    }
    throw new HttpError(400, `Incorrect code. ${attemptsLeft} attempt(s) left.`, { attemptsLeft });
  }

  // Delete the code so it can never be used again. If another request
  // already consumed it, deletedCount is 0 and we reject this one.
  const { deletedCount } = await Otp.deleteOne({ _id: record._id });
  if (deletedCount === 0) throw new HttpError(400, "This code has already been used. Please request a new code.");
  return record;
};

// What happens after a correct code, for each purpose.
const finishChallenge = async (res, email, record, { newPasswordHash }) => {
  const { purpose, data } = record;
  let user = await User.findOne({ email });
  let isNewUser = false;

  if (purpose === "login") {
    if (!user) {
      user = new User({ email, username: usernameFromEmail(email) });
      isNewUser = true;
    }
  } else if (purpose === "register") {
    if (user?.passwordHash) throw new HttpError(409, "An account with this email already exists. Please sign in.");
    if (!user) {
      user = new User({ email, username: data.username || usernameFromEmail(email) });
      isNewUser = true;
    }
    // The code proves the person owns this email, so it is safe to add a password
    // to an account that so far only used email codes or Google.
    user.passwordHash = data.passwordHash;
  } else if (purpose === "password") {
    if (!user?.passwordHash) throw new HttpError(401, "Incorrect email or password");
  } else if (purpose === "reset") {
    if (!user) throw new HttpError(400, "This code has expired or was not requested. Please request a new code.");
    user.passwordHash = newPasswordHash;
  } else if (purpose === "google") {
    if (user && user.googleId && user.googleId !== data.googleId) {
      throw new HttpError(409, "This email is already linked to a different Google account.");
    }
    if (!user) {
      user = new User({ email, username: data.username || usernameFromEmail(email), profilePic: data.picture || "" });
      isNewUser = true;
    }
    user.googleId = data.googleId;
    if (!user.profilePic && data.picture) user.profilePic = data.picture;
  }

  user.isEmailVerified = true;
  return completeSignIn(res, user, { isNewUser, purpose });
};

// ---------- route handlers ----------

// POST /api/auth/send-otp  { email }  or  { challengeToken } to resend a step-2 code.
export const sendOTP = async (req, res) => {
  try {
    if (req.body?.challengeToken !== undefined) {
      const challenge = verifyChallengeToken(req.body.challengeToken);
      if (!challenge) throw new HttpError(401, "This sign-in has expired. Please start again.");
      const pending = await Otp.findOne({ email: challenge.email, challengeId: challenge.challengeId }).lean();
      if (!pending) throw new HttpError(400, "This sign-in has expired. Please start again.");
      const info = await issueCode(challenge.email, {
        purpose: challenge.purpose,
        challengeId: challenge.challengeId,
        data: pending.data,
      });
      return res.status(200).json(info);
    }

    const email = normalizeEmail(req.body?.email);
    const emailError = validateEmail(email);
    if (emailError) throw new HttpError(400, emailError);
    return res.status(200).json(await issueCode(email));
  } catch (error) {
    return handleError(res, error, "sendOTP");
  }
};

// POST /api/auth/verify-otp
//   { email, otp }                                  email-code sign-in
//   { challengeToken, otp }                         step 2 of password / Google sign-in
//   { challengeToken, otp, newPassword }            finish a password reset
export const verifyOTP = async (req, res) => {
  try {
    const otp = String(req.body?.otp || "").trim();
    const otpError = validateOTPFormat(otp);
    if (otpError) throw new HttpError(400, otpError);

    let email;
    let purpose = "login";
    let challengeId = null;
    if (req.body?.challengeToken !== undefined) {
      const challenge = verifyChallengeToken(req.body.challengeToken);
      if (!challenge) throw new HttpError(401, "This sign-in has expired. Please start again.");
      ({ email, purpose, challengeId } = challenge);
    } else {
      email = normalizeEmail(req.body?.email);
      const emailError = validateEmail(email);
      if (emailError) throw new HttpError(400, emailError);
    }

    // Check the new password before using up the code.
    let newPasswordHash;
    if (purpose === "reset") {
      const passwordError = validatePassword(req.body?.newPassword);
      if (passwordError) throw new HttpError(400, passwordError);
      newPasswordHash = await hashPassword(req.body.newPassword);
    }

    const record = await consumeCode(email, otp, { purpose, challengeId });
    return await finishChallenge(res, email, record, { newPasswordHash });
  } catch (error) {
    return handleError(res, error, "verifyOTP");
  }
};

// POST /api/auth/register  { email, password, username? }  -> step 1 of 2
export const register = async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const { password } = req.body || {};
    const username = typeof req.body?.username === "string" ? req.body.username.trim() : "";

    const validationError = validateEmail(email) || validatePassword(password) || (username ? validateUsername(username) : null);
    if (validationError) throw new HttpError(400, validationError);

    const existing = await User.findOne({ email }).select("passwordHash");
    if (existing?.passwordHash) {
      throw new HttpError(409, "An account with this email already exists. Please sign in.");
    }

    ensureEmailCanBeSent();
    const passwordHash = await hashPassword(password);
    return await startChallenge(res, email, "register", { passwordHash, username: username || undefined });
  } catch (error) {
    return handleError(res, error, "register");
  }
};

// POST /api/auth/login  { email, password }  -> step 1 of 2
export const login = async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const password = req.body?.password;
    if (validateEmail(email) || typeof password !== "string" || !password) {
      throw new HttpError(400, "Please enter your email and password");
    }

    // Same message whether the email or the password is wrong, so the response does
    // not reveal which emails have an account.
    const user = await User.findOne({ email }).select("passwordHash");
    if (!(await isPasswordCorrect(password, user?.passwordHash))) {
      throw new HttpError(401, "Incorrect email or password");
    }

    return await startChallenge(res, email, "password");
  } catch (error) {
    return handleError(res, error, "login");
  }
};

// POST /api/auth/forgot-password  { email }  -> step 1 of 2 (also used to SET a first password)
export const forgotPassword = async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const emailError = validateEmail(email);
    if (emailError) throw new HttpError(400, emailError);
    ensureEmailCanBeSent();

    const user = await User.findOne({ email }).select("_id");
    if (user) return await startChallenge(res, email, "reset");

    // No account: answer exactly like a real request (but send nothing),
    // so this endpoint cannot be used to find out who has an account.
    return res.status(200).json({
      otpRequired: true,
      challengeToken: signChallengeToken({ email, purpose: "reset", challengeId: crypto.randomUUID() }),
      challengeExpiresIn: CHALLENGE_EXPIRES_IN_SECONDS,
      email,
      purpose: "reset",
      message: isMailerConfigured()
        ? "A 6-digit code has been sent to your email."
        : "Development mode: the code was printed in the auth-service logs.",
      expiresIn: OTP_EXPIRY_MS / 1000,
      resendAfter: OTP_RESEND_COOLDOWN_MS / 1000,
    });
  } catch (error) {
    return handleError(res, error, "forgotPassword");
  }
};

// POST /api/auth/google  { credential }  -> step 1 of 2
export const googleSignIn = async (req, res) => {
  try {
    if (!env.googleClientId) {
      throw new HttpError(503, "Google sign-in is not configured on the server (GOOGLE_CLIENT_ID missing).");
    }

    const credential = req.body?.credential;
    if (typeof credential !== "string" || credential.length < 20 || credential.length > 5000) {
      throw new HttpError(400, "Google credential is required");
    }

    // Google's official library checks the signature, expiry, issuer and audience.
    let payload;
    try {
      const googleClient = await getGoogleClient();
      const ticket = await googleClient.verifyIdToken({ idToken: credential, audience: env.googleClientId });
      payload = ticket.getPayload();
    } catch {
      // Do not log the error message: it can contain parts of the token.
      console.warn("[auth-service] Google ID token verification failed");
      throw new HttpError(401, "Google sign-in failed. Please try again.");
    }

    if (!payload?.email || !payload.email_verified) {
      throw new HttpError(401, "Your Google account email is not verified.");
    }

    const email = normalizeEmail(payload.email);
    const existing = await User.findOne({ email }).select("googleId");
    if (existing?.googleId && existing.googleId !== payload.sub) {
      throw new HttpError(409, "This email is already linked to a different Google account.");
    }

    const nameFromGoogle = (payload.name || "").replace(/[^a-zA-Z0-9_. -]/g, "").trim().slice(0, 30);
    return await startChallenge(res, email, "google", {
      googleId: payload.sub,
      username: nameFromGoogle.length >= 2 ? nameFromGoogle : undefined,
      picture: payload.picture || undefined,
    });
  } catch (error) {
    return handleError(res, error, "googleSignIn");
  }
};

// POST /api/auth/logout
export const logout = (req, res) => {
  clearAuthCookie(res);
  return res.status(200).json({ message: "Logged out successfully" });
};

// GET /api/auth/config — tells the frontend which sign-in methods are available.
export const getAuthConfig = (req, res) => {
  const emailEnabled = isMailerConfigured() || env.devLogOtp;
  return res.status(200).json({
    emailOtpEnabled: emailEnabled,
    passwordEnabled: emailEnabled, // password sign-in always needs the emailed code too
    googleEnabled: Boolean(env.googleClientId),
  });
};
