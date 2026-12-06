// Small hand-written validators. Each returns an error message or null.

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const USERNAME_REGEX = /^[a-zA-Z0-9_. -]+$/;

export const normalizeEmail = (email) => String(email || "").trim().toLowerCase();

export const validateEmail = (email) => {
  if (!email) return "Email is required";
  if (email.length > 254 || !EMAIL_REGEX.test(email)) return "Please enter a valid email address";
  return null;
};

export const validateOTPFormat = (otp) => {
  if (!/^\d{6}$/.test(String(otp || ""))) return "The code must be 6 digits";
  return null;
};

export const validateUsername = (username) => {
  if (typeof username !== "string") return "Username is required";
  const trimmed = username.trim();
  if (trimmed.length < 2 || trimmed.length > 30) return "Username must be 2 to 30 characters";
  if (!USERNAME_REGEX.test(trimmed)) return "Username can only contain letters, numbers, spaces, dots, dashes and underscores";
  return null;
};

export const validateProfilePic = (url) => {
  if (url === "") return null; // empty means "remove picture"
  if (typeof url !== "string" || url.length > 500) return "Profile picture URL is too long";
  try {
    const parsed = new URL(url);
    if (!["http:", "https:"].includes(parsed.protocol)) return "Profile picture must be an http(s) URL";
  } catch {
    return "Profile picture must be a valid URL";
  }
  return null;
};

// Builds a readable default username from an email address, e.g. "jane.doe@x.com" -> "jane.doe".
export const usernameFromEmail = (email) => {
  const localPart = email.split("@")[0].replace(/[^a-zA-Z0-9_.-]/g, "");
  const name = localPart.slice(0, 30);
  return name.length >= 2 ? name : `user${Math.floor(1000 + Math.random() * 9000)}`;
};
