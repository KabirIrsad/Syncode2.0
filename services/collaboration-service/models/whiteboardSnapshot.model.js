import mongoose from "mongoose";

// The latest whiteboard state of a room (one document per room).
// Records are stored as a JSON string because tldraw record keys
// may contain characters that MongoDB does not allow in field names.
const whiteboardSnapshotSchema = new mongoose.Schema(
  {
    roomId: { type: String, required: true, unique: true },
    data: { type: String, default: "{}" },
    updatedBy: { type: String },
  },
  { timestamps: true }
);

const WhiteboardSnapshot = mongoose.model("WhiteboardSnapshot", whiteboardSnapshotSchema);

export default WhiteboardSnapshot;
