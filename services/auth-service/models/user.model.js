import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: true,
      trim: true,
      minLength: 2,
      maxLength: 30,
    },
    email: {
      type: String,
      required: true,
      unique: true, // one account per email (code, password and Google share it)
      lowercase: true,
      trim: true,
    },
    // Only set for users who have signed in with Google at least once.
    googleId: {
      type: String,
      default: undefined,
    },
    // bcrypt hash. Only set for users who created a password. Never sent to the frontend.
    passwordHash: {
      type: String,
      default: undefined,
    },
    profilePic: {
      type: String,
      default: "",
    },
    isEmailVerified: {
      type: Boolean,
      default: false,
    },
    lastLoginAt: {
      type: Date,
    },
  },
  { timestamps: true } // adds createdAt and updatedAt
);

// A sparse unique index allows many users without googleId,
// but never two users with the same googleId.
userSchema.index({ googleId: 1 }, { unique: true, sparse: true });

// Shape of the user object sent to the frontend.
userSchema.methods.toPublicJSON = function () {
  return {
    _id: this._id,
    username: this.username,
    email: this.email,
    profilePic: this.profilePic,
    isEmailVerified: this.isEmailVerified,
    hasGoogle: Boolean(this.googleId),
    hasPassword: Boolean(this.passwordHash),
    createdAt: this.createdAt,
  };
};

const User = mongoose.model("User", userSchema);

export default User;
