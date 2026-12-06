import mongoose from "mongoose";

const messageSchema = new mongoose.Schema(
  {
    roomId: { type: String, required: true },
    senderId: { type: String, required: true },
    // Copied from the token at send time so we can show messages without calling the auth service.
    senderName: { type: String, required: true },
    senderPic: { type: String, default: "" },
    content: { type: String, required: true, maxLength: 2000 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

// Loading "the latest 50 messages of a room" uses this index.
messageSchema.index({ roomId: 1, createdAt: -1 });

messageSchema.methods.toClientJSON = function () {
  return {
    id: this._id.toString(),
    roomId: this.roomId,
    senderId: this.senderId,
    senderName: this.senderName,
    senderPic: this.senderPic,
    content: this.content,
    createdAt: this.createdAt,
  };
};

const Message = mongoose.model("Message", messageSchema);

export default Message;
