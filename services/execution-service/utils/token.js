import jwt from "jsonwebtoken";
import env from "../config/env.js";

// Must match the cookie name used by the auth service.
export const AUTH_COOKIE_NAME = "syncode_token";

// Verifies a token issued by the auth service and returns the user it describes.
export const verifyAuthToken = (token) => {
  const decoded = jwt.verify(token, env.jwtSecret, { issuer: "syncode-auth" });
  // Session tokens have no audience and always carry a userId. This rejects the
  // short-lived "challenge" tokens used between the two sign-in steps.
  if (decoded.aud || typeof decoded.userId !== "string") throw new Error("Not a session token");
  return {
    id: decoded.userId,
    username: decoded.username,
    email: decoded.email,
    profilePic: decoded.profilePic || "",
  };
};
