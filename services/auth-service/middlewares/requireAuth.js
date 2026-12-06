import User from "../models/user.model.js";
import { clearAuthCookie, getTokenFromRequest, verifyAuthToken } from "../utils/token.js";

// Protects routes: verifies the JWT and loads the user from the database.
const requireAuth = async (req, res, next) => {
  try {
    const token = getTokenFromRequest(req);
    if (!token) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    let decoded;
    try {
      decoded = verifyAuthToken(token);
    } catch {
      clearAuthCookie(res);
      return res.status(401).json({ error: "Session expired. Please sign in again." });
    }

    const user = await User.findById(decoded.userId);
    if (!user) {
      clearAuthCookie(res);
      return res.status(401).json({ error: "User not found" });
    }

    req.user = user;
    return next();
  } catch (error) {
    console.error("[auth-service] requireAuth error:", error.message);
    return res.status(500).json({ error: "Internal server error" });
  }
};

export default requireAuth;
