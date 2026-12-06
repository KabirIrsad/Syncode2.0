import mongoose from "mongoose";

// One active OTP per email; a new code replaces the old one and a successful check
// deletes it. "purpose" says what the code confirms:
//   login    - passwordless sign-in with just an email code
//   register - creating an account with a password (step 2 of 2)
//   password - signing in with email + password (step 2 of 2)
//   google   - signing in with Google (step 2 of 2)
//   reset    - setting or resetting a password
// Every purpose except "login" belongs to a challenge (challengeId), so the
// code can only be used together with the challenge token from step 1.
const otpSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    // HMAC-SHA256 of the code. The plain-text code is never stored.
    hashedOTP: {
      type: String,
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    attempts: {
      type: Number,
      default: 0,
    },
    purpose: {
      type: String,
      enum: ["login", "register", "password", "google", "reset"],
      default: "login",
    },
    challengeId: {
      type: String,
      default: null,
    },
    // What step 1 already checked and step 2 needs to finish, for example the
    // bcrypt hash of the chosen password or the Google account ID. Never the password itself.
    data: {
      passwordHash: String,
      username: String,
      googleId: String,
      picture: String,
    },
  },
  { timestamps: true } // createdAt is used for the resend cooldown
);

// TTL index: MongoDB automatically deletes the document once expiresAt has passed.
otpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const Otp = mongoose.model("Otp", otpSchema);

export default Otp;
