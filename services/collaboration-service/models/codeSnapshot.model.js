import mongoose from "mongoose";

// A saved version of a room's code, used for the version history panel.
const codeSnapshotSchema = new mongoose.Schema(
  {
    roomId: { type: String, required: true },
    code: { type: String, required: true },
    language: { type: String, required: true },
    savedBy: {
      userId: String,
      username: String,
    },
    // auto = periodic save, manual = "Save version" button, restore = backup taken before a restore
    reason: { type: String, enum: ["auto", "manual", "restore"], default: "auto" },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

codeSnapshotSchema.index({ roomId: 1, createdAt: -1 });

const CodeSnapshot = mongoose.model("CodeSnapshot", codeSnapshotSchema);

export default CodeSnapshot;
