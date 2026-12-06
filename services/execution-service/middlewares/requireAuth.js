import { AUTH_COOKIE_NAME, verifyAuthToken } from "../utils/token.js";

// Verifies the JWT issued by the auth service. No database lookup is needed:
// the token signature proves who the user is.
const requireAuth = (req, res, next) => {
  let token = req.cookies?.[AUTH_COOKIE_NAME];
  const header = req.headers.authorization || "";
  if (!token && header.startsWith("Bearer ")) token = header.slice(7);

  if (!token) return res.status(401).json({ error: "Not authenticated" });

  try {
    req.user = verifyAuthToken(token);
    return next();
  } catch {
    return res.status(401).json({ error: "Session expired. Please sign in again." });
  }
};

export default requireAuth;
