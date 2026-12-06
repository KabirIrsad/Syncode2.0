import User from "../models/user.model.js";
import { setAuthCookie, signAuthToken } from "../utils/token.js";
import { validateProfilePic, validateUsername } from "../utils/validators.js";

// GET /api/auth/me
export const getMe = (req, res) => {
  return res.status(200).json({ user: req.user.toPublicJSON() });
};

// PUT /api/auth/profile
export const updateProfile = async (req, res) => {
  try {
    const { username, profilePic } = req.body || {};

    if (username === undefined && profilePic === undefined) {
      return res.status(400).json({ error: "Nothing to update" });
    }

    if (username !== undefined) {
      const usernameError = validateUsername(username);
      if (usernameError) return res.status(400).json({ error: usernameError });
      req.user.username = username.trim();
    }

    if (profilePic !== undefined) {
      const picture = typeof profilePic === "string" ? profilePic.trim() : profilePic;
      const pictureError = validateProfilePic(picture);
      if (pictureError) return res.status(400).json({ error: pictureError });
      req.user.profilePic = picture;
    }

    await req.user.save();

    // The token contains the username and picture, so issue a fresh one.
    setAuthCookie(res, signAuthToken(req.user));

    return res.status(200).json({ user: req.user.toPublicJSON() });
  } catch (error) {
    console.error("[auth-service] updateProfile error:", error.message);
    return res.status(500).json({ error: "Internal server error" });
  }
};
