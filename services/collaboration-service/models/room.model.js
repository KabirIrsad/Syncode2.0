import mongoose from "mongoose";
import { DEFAULT_CODE, DEFAULT_LANGUAGE, ROLES } from "../config/constants.js";

// userId comes from the auth service token. We keep a copy of the
// username/picture because the two services do not share a database.
const memberSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true },
    username: { type: String, required: true },
    profilePic: { type: String, default: "" },
    role: { type: String, enum: ROLES, default: "editor" },
    joinedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const roomSchema = new mongoose.Schema(
  {
    roomId: { type: String, required: true, unique: true },
    name: { type: String, required: true, trim: true, maxLength: 60 },
    ownerId: { type: String, required: true, index: true },
    members: { type: [memberSchema], default: [] },
    visibility: { type: String, enum: ["public", "private"], default: "private" },
    // Role given to people who join through the invite link (or the room ID if public).
    defaultRole: { type: String, enum: ["editor", "viewer"], default: "editor" },
    inviteCode: { type: String, required: true, unique: true },

    // Latest auto-saved code. Older versions live in CodeSnapshot.
    code: { type: String, default: DEFAULT_CODE },
    language: { type: String, default: DEFAULT_LANGUAGE },
    codeUpdatedAt: { type: Date },
    lastEditedBy: {
      userId: String,
      username: String,
    },
  },
  { timestamps: true }
);

// "Rooms I am a member of, most recently active first" — used by the dashboard.
roomSchema.index({ "members.userId": 1, updatedAt: -1 });

roomSchema.methods.getMember = function (userId) {
  return this.members.find((member) => member.userId === userId) || null;
};

// What the frontend receives. The invite code is only shown to owners and editors.
roomSchema.methods.toClientJSON = function (userId) {
  const me = this.getMember(userId);
  const canInvite = me && (me.role === "owner" || me.role === "editor");
  return {
    roomId: this.roomId,
    name: this.name,
    ownerId: this.ownerId,
    visibility: this.visibility,
    defaultRole: this.defaultRole,
    language: this.language,
    members: this.members,
    memberCount: this.members.length,
    myRole: me ? me.role : null,
    isMember: Boolean(me),
    inviteCode: canInvite ? this.inviteCode : undefined,
    codeUpdatedAt: this.codeUpdatedAt,
    lastEditedBy: this.lastEditedBy,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

const Room = mongoose.model("Room", roomSchema);

export default Room;
