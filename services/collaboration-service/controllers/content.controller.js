import { MESSAGES_PAGE_SIZE } from "../config/constants.js";
import CodeSnapshot from "../models/codeSnapshot.model.js";
import Message from "../models/message.model.js";
import { createSnapshot, getActiveRoomState, replaceCode } from "../services/roomState.service.js";
import { broadcastCodeRestored, broadcastHistoryUpdated } from "../socket/index.js";

const handleError = (res, label, error) => {
  console.error(`[collaboration-service] ${label} error:`, error.message);
  return res.status(500).json({ error: "Internal server error" });
};

// Returns the latest code, preferring the live (not yet saved) version if the room is active.
const getCurrentCode = (room) => {
  const state = getActiveRoomState(room.roomId);
  return state ? { code: state.code, language: state.language } : { code: room.code, language: room.language };
};

// GET /api/rooms/:id/messages?before=<ISO date> — latest 50 messages (oldest first).
export const getMessages = async (req, res) => {
  try {
    const query = { roomId: req.room.roomId };
    if (req.query.before) {
      const before = new Date(req.query.before);
      if (Number.isNaN(before.getTime())) return res.status(400).json({ error: "Invalid 'before' date" });
      query.createdAt = { $lt: before };
    }
    const messages = await Message.find(query).sort({ createdAt: -1 }).limit(MESSAGES_PAGE_SIZE);
    return res.status(200).json({
      messages: messages.reverse().map((message) => message.toClientJSON()),
      hasMore: messages.length === MESSAGES_PAGE_SIZE,
    });
  } catch (error) {
    return handleError(res, "getMessages", error);
  }
};

// GET /api/rooms/:id/code
export const getCode = (req, res) => {
  const { code, language } = getCurrentCode(req.room);
  return res.status(200).json({
    code,
    language,
    codeUpdatedAt: req.room.codeUpdatedAt,
    lastEditedBy: req.room.lastEditedBy,
  });
};

// GET /api/rooms/:id/history — saved versions, newest first.
export const getHistory = async (req, res) => {
  try {
    const snapshots = await CodeSnapshot.find({ roomId: req.room.roomId }).sort({ createdAt: -1 });
    return res.status(200).json({
      snapshots: snapshots.map((snapshot) => ({
        id: snapshot._id.toString(),
        code: snapshot.code,
        language: snapshot.language,
        savedBy: snapshot.savedBy,
        reason: snapshot.reason,
        createdAt: snapshot.createdAt,
      })),
    });
  } catch (error) {
    return handleError(res, "getHistory", error);
  }
};

// POST /api/rooms/:id/history — save the current code as a named point in history.
export const saveVersion = async (req, res) => {
  try {
    const { code, language } = getCurrentCode(req.room);
    if (!code.trim()) return res.status(400).json({ error: "There is no code to save" });
    const snapshot = await createSnapshot({ roomId: req.room.roomId, code, language, user: req.user, reason: "manual" });
    broadcastHistoryUpdated(req.room.roomId);
    return res.status(201).json({ snapshot: { id: snapshot._id.toString(), createdAt: snapshot.createdAt } });
  } catch (error) {
    return handleError(res, "saveVersion", error);
  }
};

// POST /api/rooms/:id/history/:snapshotId/restore
export const restoreVersion = async (req, res) => {
  try {
    const { snapshotId } = req.params;
    if (!/^[a-f0-9]{24}$/.test(snapshotId)) return res.status(400).json({ error: "Invalid version ID" });

    const snapshot = await CodeSnapshot.findOne({ _id: snapshotId, roomId: req.room.roomId });
    if (!snapshot) return res.status(404).json({ error: "Version not found" });

    // Back up the current code first, so a restore can always be undone.
    const current = getCurrentCode(req.room);
    if (current.code.trim() && current.code !== snapshot.code) {
      await createSnapshot({ roomId: req.room.roomId, ...current, user: req.user, reason: "restore" });
    }

    await replaceCode(req.room.roomId, snapshot.code, snapshot.language, req.user);
    broadcastCodeRestored(req.room.roomId, { code: snapshot.code, language: snapshot.language, username: req.user.username });
    broadcastHistoryUpdated(req.room.roomId);

    return res.status(200).json({ code: snapshot.code, language: snapshot.language });
  } catch (error) {
    return handleError(res, "restoreVersion", error);
  }
};
