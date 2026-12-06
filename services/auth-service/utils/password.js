import bcrypt from "bcryptjs";

// bcrypt with cost 12: slow on purpose, so stolen hashes are expensive to crack.
const BCRYPT_COST = 12;

// bcrypt only uses the first 72 bytes of a password, so longer ones are rejected.
const MAX_PASSWORD_BYTES = 72;

export const validatePassword = (password) => {
  if (typeof password !== "string" || password.length === 0) return "Password is required";
  if (password.length < 8) return "Password must be at least 8 characters";
  if (Buffer.byteLength(password, "utf8") > MAX_PASSWORD_BYTES) return "Password is too long (maximum 72 characters)";
  if (!/[a-zA-Z]/.test(password) || !/\d/.test(password)) return "Password must contain at least one letter and one number";
  return null;
};

export const hashPassword = (password) => bcrypt.hash(password, BCRYPT_COST);

// A fixed hash to compare against when the account does not exist or has no password,
// so a wrong email takes as long as a wrong password (no account guessing by timing).
const DUMMY_HASH = bcrypt.hashSync("syncode-dummy-password-1", BCRYPT_COST);

export const isPasswordCorrect = async (password, passwordHash) => {
  const matches = await bcrypt.compare(password, passwordHash || DUMMY_HASH);
  return Boolean(passwordHash) && matches;
};
