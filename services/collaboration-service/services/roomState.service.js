// Keeps the live state (code, language, whiteboard) of rooms that currently have
// connected users, and saves it to MongoDB with a debounce.
//
// NOTE: this state lives in the memory of a single collaboration-service process.
// That is fine for this project, but running several instances would need a shared
// store (for example Redis) — see the README "Limitations" section.

import {
  AUTOSAVE_DELAY_MS,
  AUTO_SNAPSHOT_INTERVAL_MS,
  MAX_SNAPSHOTS_PER_ROOM,
  WHITEBOARD_SAVE_DELAY_MS,
} from "../config/constants.js";
import CodeSnapshot from "../models/codeSnapshot.model.js";
import Room from "../models/room.model.js";
import WhiteboardSnapshot from "../models/whiteboardSnapshot.model.js";

const activeRooms = new Map(); // roomId -> state object
const loadingRooms = new Map(); // roomId -> Promise (avoids loading the same room twice)

// Called after code is written to the database (set by the socket layer to notify clients).
let onCodeSaved = () => {};
export const setOnCodeSaved = (callback) => {
  onCodeSaved = callback;
};

// Only these tldraw record types belong to the shared document.
// Camera, pointer and selection records are per-user and are never synced.
const DOCUMENT_RECORD_TYPES = new Set(["document", "page", "shape", "asset", "binding"]);
const isDocumentRecord = (record) => record && typeof record.id === "string" && DOCUMENT_RECORD_TYPES.has(record.typeName);

const MAX_WHITEBOARD_BYTES = 8 * 1024 * 1024;

// ---------- snapshots (version history) ----------

export const createSnapshot = async ({ roomId, code, language, user, reason }) => {
  const snapshot = await CodeSnapshot.create({
    roomId,
    code,
    language,
    savedBy: { userId: user.id, username: user.username },
    reason,
  });

  // Keep only the newest MAX_SNAPSHOTS_PER_ROOM versions.
  const oldSnapshots = await CodeSnapshot.find({ roomId })
    .sort({ createdAt: -1 })
    .skip(MAX_SNAPSHOTS_PER_ROOM)
    .select("_id");
  if (oldSnapshots.length > 0) {
    await CodeSnapshot.deleteMany({ _id: { $in: oldSnapshots.map((s) => s._id) } });
  }

  const state = activeRooms.get(roomId);
  if (state) {
    state.lastSnapshotAt = Date.now();
    state.lastSnapshotCode = code;
  }
  return snapshot;
};

// ---------- loading and releasing rooms ----------

const loadRoomState = async (roomId) => {
  const room = await Room.findOne({ roomId }).select("code language codeUpdatedAt");
  if (!room) return null;

  const [whiteboard, lastSnapshot] = await Promise.all([
    WhiteboardSnapshot.findOne({ roomId }),
    CodeSnapshot.findOne({ roomId }).sort({ createdAt: -1 }).select("code createdAt"),
  ]);

  let whiteboardRecords = {};
  try {
    whiteboardRecords = whiteboard ? JSON.parse(whiteboard.data) : {};
  } catch {
    whiteboardRecords = {};
  }

  return {
    roomId,
    code: room.code,
    language: room.language,
    savedCode: room.code,
    savedLanguage: room.language,
    lastSavedAt: room.codeUpdatedAt || null,
    lastEditor: null,
    saveTimer: null,
    lastSnapshotAt: lastSnapshot ? lastSnapshot.createdAt.getTime() : 0,
    lastSnapshotCode: lastSnapshot ? lastSnapshot.code : null,
    whiteboard: whiteboardRecords,
    whiteboardDirty: false,
    whiteboardTimer: null,
    whiteboardEditor: null,
  };
};

export const getRoomState = async (roomId) => {
  if (activeRooms.has(roomId)) return activeRooms.get(roomId);
  if (!loadingRooms.has(roomId)) {
    loadingRooms.set(
      roomId,
      loadRoomState(roomId)
        .then((state) => {
          if (state) activeRooms.set(roomId, state);
          return state;
        })
        .finally(() => loadingRooms.delete(roomId))
    );
  }
  return loadingRooms.get(roomId);
};

export const getActiveRoomState = (roomId) => activeRooms.get(roomId) || null;

// ---------- code auto-save ----------

const flushCode = async (state) => {
  clearTimeout(state.saveTimer);
  state.saveTimer = null;

  // Skip the write if nothing changed since the last save.
  if (state.code === state.savedCode && state.language === state.savedLanguage) return;

  const code = state.code;
  const language = state.language;
  const editor = state.lastEditor;
  const savedAt = new Date();

  await Room.updateOne(
    { roomId: state.roomId },
    {
      code,
      language,
      codeUpdatedAt: savedAt,
      ...(editor ? { lastEditedBy: { userId: editor.id, username: editor.username } } : {}),
    }
  );
  state.savedCode = code;
  state.savedLanguage = language;
  state.lastSavedAt = savedAt;

  // Create an automatic version at most every AUTO_SNAPSHOT_INTERVAL_MS, and only if the code changed.
  const snapshotIsDue = Date.now() - state.lastSnapshotAt >= AUTO_SNAPSHOT_INTERVAL_MS;
  if (editor && snapshotIsDue && code.trim() && code !== state.lastSnapshotCode) {
    await createSnapshot({ roomId: state.roomId, code, language, user: editor, reason: "auto" });
  }

  onCodeSaved(state.roomId, { savedAt, savedBy: editor ? editor.username : null });
};

const scheduleCodeSave = (state) => {
  clearTimeout(state.saveTimer);
  state.saveTimer = setTimeout(() => {
    flushCode(state).catch((error) => console.error("[collaboration-service] Auto-save failed:", error.message));
  }, AUTOSAVE_DELAY_MS);
};

export const updateCode = (roomId, code, user) => {
  const state = activeRooms.get(roomId);
  if (!state) return;
  state.code = code;
  state.lastEditor = user;
  scheduleCodeSave(state);
};

export const updateLanguage = (roomId, language, user) => {
  const state = activeRooms.get(roomId);
  if (!state) return;
  state.language = language;
  state.lastEditor = user;
  scheduleCodeSave(state);
};

// Replaces the code immediately (used when restoring a version) and saves it right away.
export const replaceCode = async (roomId, code, language, user) => {
  const state = activeRooms.get(roomId);
  if (!state) {
    const savedAt = new Date();
    await Room.updateOne(
      { roomId },
      { code, language, codeUpdatedAt: savedAt, lastEditedBy: { userId: user.id, username: user.username } }
    );
    return;
  }
  state.code = code;
  state.language = language;
  state.lastEditor = user;
  await flushCode(state);
};

// ---------- whiteboard ----------

const flushWhiteboard = async (state) => {
  clearTimeout(state.whiteboardTimer);
  state.whiteboardTimer = null;
  if (!state.whiteboardDirty) return;

  const data = JSON.stringify(state.whiteboard);
  if (Buffer.byteLength(data) > MAX_WHITEBOARD_BYTES) {
    console.warn(`[collaboration-service] Whiteboard for ${state.roomId} is too large to save`);
    return;
  }
  state.whiteboardDirty = false;
  await WhiteboardSnapshot.updateOne(
    { roomId: state.roomId },
    { data, updatedBy: state.whiteboardEditor },
    { upsert: true }
  );
};

// Applies tldraw store changes ({ added, updated, removed }) to the server copy.
export const applyWhiteboardChanges = (roomId, changeList, user) => {
  const state = activeRooms.get(roomId);
  if (!state) return;

  for (const entry of changeList) {
    const { added = {}, updated = {}, removed = {} } = entry?.changes || {};
    Object.values(added).forEach((record) => {
      if (isDocumentRecord(record)) state.whiteboard[record.id] = record;
    });
    Object.values(updated).forEach((pair) => {
      const nextRecord = Array.isArray(pair) ? pair[1] : null;
      if (isDocumentRecord(nextRecord)) state.whiteboard[nextRecord.id] = nextRecord;
    });
    Object.values(removed).forEach((record) => {
      if (record && typeof record.id === "string") delete state.whiteboard[record.id];
    });
  }

  state.whiteboardDirty = true;
  state.whiteboardEditor = user.id;
  clearTimeout(state.whiteboardTimer);
  state.whiteboardTimer = setTimeout(() => {
    flushWhiteboard(state).catch((error) => console.error("[collaboration-service] Whiteboard save failed:", error.message));
  }, WHITEBOARD_SAVE_DELAY_MS);
};

// ---------- cleanup ----------

// Saves everything for a room and removes it from memory (called when the last user leaves).
// isRoomEmpty is checked again after saving, in case someone joined in the meantime.
export const releaseRoom = async (roomId, isRoomEmpty) => {
  const state = activeRooms.get(roomId);
  if (!state) return;
  await Promise.all([flushCode(state), flushWhiteboard(state)]);
  if (isRoomEmpty() && activeRooms.get(roomId) === state) {
    activeRooms.delete(roomId);
  }
};

// Removes a deleted room from memory without saving.
export const discardRoom = (roomId) => {
  const state = activeRooms.get(roomId);
  if (!state) return;
  clearTimeout(state.saveTimer);
  clearTimeout(state.whiteboardTimer);
  activeRooms.delete(roomId);
};

// Saves all rooms; used on shutdown so no edits are lost when the container stops.
export const flushAllRooms = async () => {
  const states = [...activeRooms.values()];
  await Promise.all(states.map((state) => Promise.all([flushCode(state), flushWhiteboard(state)])));
};
