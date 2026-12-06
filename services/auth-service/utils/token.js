import jwt from "jsonwebtoken";
import env from "../config/env.js";

export const AUTH_COOKIE_NAME = "syncode_token";

// The token carries the basic profile so the collaboration service can identify
// the user without calling this service or reading its database.
// "amr" (authentication methods) records how the user signed in, e.g. ["pwd", "otp"].
export const signAuthToken = (user, amr = ["otp"]) => {
  return jwt.sign(
    {
      userId: user._id.toString(),
      username: user.username,
      email: user.email,
      profilePic: user.profilePic || "",
      amr,
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn, issuer: "syncode-auth" }
  );
};

export const verifyAuthToken = (token) => {
  const payload = jwt.verify(token, env.jwtSecret, { issuer: "syncode-auth" });
  // A challenge token has an audience; a session token does not.
  if (payload.aud) throw new Error("Not a session token");
  return payload;
};

// ---------- two-step sign-in ----------
// After step 1 (password or Google) the browser gets a short-lived "challenge token".
// It is NOT a session: it only allows entering the emailed code for that one challenge.
// The audience is different, so it can never be used as a login token (and vice versa).
const CHALLENGE_AUDIENCE = "syncode-otp-challenge";
export const CHALLENGE_EXPIRES_IN_SECONDS = 15 * 60;

export const signChallengeToken = ({ email, purpose, challengeId }) => {
  return jwt.sign({ email, purpose, challengeId }, env.jwtSecret, {
    expiresIn: CHALLENGE_EXPIRES_IN_SECONDS,
    issuer: "syncode-auth",
    audience: CHALLENGE_AUDIENCE,
  });
};

// Returns the payload, or null if the token is missing, expired or tampered with.
export const verifyChallengeToken = (token) => {
  if (typeof token !== "string" || token.length > 2000) return null;
  try {
    return jwt.verify(token, env.jwtSecret, { issuer: "syncode-auth", audience: CHALLENGE_AUDIENCE });
  } catch {
    return null;
  }
};

const cookieOptions = () => ({
  httpOnly: true, // not readable from JavaScript, protects against XSS token theft
  secure: env.cookieSecure,
  sameSite: env.cookieSameSite,
  path: "/",
});

export const setAuthCookie = (res, token) => {
  const decoded = jwt.decode(token);
  res.cookie(AUTH_COOKIE_NAME, token, {
    ...cookieOptions(),
    maxAge: decoded.exp * 1000 - Date.now(),
  });
};

export const clearAuthCookie = (res) => {
  res.clearCookie(AUTH_COOKIE_NAME, cookieOptions());
};

// Reads the token from the cookie, or from "Authorization: Bearer <token>" (useful for API clients).
export const getTokenFromRequest = (req) => {
  const cookieToken = req.cookies?.[AUTH_COOKIE_NAME];
  if (cookieToken) return cookieToken;
  const header = req.headers.authorization || "";
  if (header.startsWith("Bearer ")) return header.slice(7);
  return null;
};
