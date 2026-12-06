// Real-time collaboration over Socket.IO.
//
// The event names are the same as in the original Syncode server
// (join, joined, sync-changes, code-change, message, canvas-change, disconnected)
// with a few additions (language-change, delete-message, code-saved, ...).

import { parse as parseCookie } from "cookie";
import { Server } from "socket.io";
import env from "../config/env.js";
import { MAX_CODE_LENGTH, MAX_MESSAGE_LENGTH, SUPPORTED_LANGUAGES } from "../config/constants.js";
import Message from "../models/message.model.js";
import Room from "../models/room.model.js";
import {
  applyWhiteboardChanges,
  getRoomState,
  releaseRoom,
  setOnCodeSaved,
  updateCode,
  updateLanguage,
} from "../services/roomState.service.js";
import { hit } from "../redis/rateLimitStore.js";
import { AUTH_COOKIE_NAME, verifyAuthToken } from "../utils/token.js";
import { isValidRoomId } from "../utils/validators.js";

let io = null;

// ---------- helpers ----------

// Everyone currently connected to a room (one entry per socket/tab).
const getAllClients = (roomId) => {
  const socketIds = io.sockets.adapter.rooms.get(roomId) || new Set();
  return [...socketIds]
    .map((socketId) => io.sockets.sockets.get(socketId))
    .filter(Boolean)
    .map((socket) => ({
      socketId: socket.id,
      userId: socket.data.user.id,
      username: socket.data.user.username,
      profilePic: socket.data.user.profilePic,
      role: socket.data.role,
    }));
};

const userHasOtherSockets = (roomId, userId, exceptSocketId) => {
  return getAllClients(roomId).some((client) => client.userId === userId && client.socketId !== exceptSocketId);
};

// Chat spam limit: at most 15 messages per 10 seconds per USER (not per tab), counted
// in Redis ("rl:chat:<userId>") so opening more tabs does not raise the limit.
const CHAT_LIMIT = 15;
const CHAT_WINDOW_MS = 10 * 1000;
const isChatRateLimited = async (userId) => {
  const { count } = await hit(`rl:chat:${userId}`, CHAT_WINDOW_MS);
  return count > CHAT_LIMIT;
};

// Cursor positions are 1-based line/column numbers, as used by the Monaco editor.
const isCursorNumber = (value) => Number.isInteger(value) && value >= 1 && value <= 1_000_000;
const isValidCursorPosition = (position) =>
  Boolean(position) && isCursorNumber(position.lineNumber) && isCursorNumber(position.column);
const isValidCursorSelection = (selection) =>
  Boolean(selection) &&
  ["startLineNumber", "startColumn", "endLineNumber", "endColumn"].every((key) => isCursorNumber(selection[key]));

// Checks that the socket joined this room and (optionally) that its role can edit.
const canAct = (socket, roomId, { needsEdit = false } = {}) => {
  if (!roomId || socket.data.roomId !== roomId) return false;
  if (needsEdit && !["owner", "editor"].includes(socket.data.role)) {
    socket.emit("room-error", { message: "You have view-only access to this room." });
    return false;
  }
  return true;
};

// ---------- functions used by REST controllers ----------

// Updates the role of a user's live sockets after the owner changes it.
export const updateLiveRole = (roomId, userId, role) => {
  if (!io) return;
  for (const client of getAllClients(roomId)) {
    if (client.userId === userId) {
      const socket = io.sockets.sockets.get(client.socketId);
      socket.data.role = role;
      socket.emit("role-updated", { role });
    }
  }
  io.to(roomId).emit("presence", { clients: getAllClients(roomId) });
};

// Disconnects a removed member from the room.
export const removeLiveUser = (roomId, userId) => {
  if (!io) return;
  for (const client of getAllClients(roomId)) {
    if (client.userId === userId) {
      const socket = io.sockets.sockets.get(client.socketId);
      socket.emit("removed-from-room", { message: "You were removed from this room." });
      socket.disconnect(true);
    }
  }
};

// Notifies and disconnects everyone when the room is deleted.
export const closeLiveRoom = (roomId) => {
  if (!io) return;
  io.to(roomId).emit("room-deleted", { message: "This room was deleted by its owner." });
  io.in(roomId).disconnectSockets(true);
};

// Sends restored code to everyone in the room.
export const broadcastCodeRestored = (roomId, { code, language, username }) => {
  if (!io) return;
  io.to(roomId).emit("code-change", { code });
  io.to(roomId).emit("language-change", { language, username });
  io.to(roomId).emit("code-restored", { username });
  // The restored code is already saved, so tell clients (they show "Saving..." after a code-change).
  io.to(roomId).emit("code-saved", { savedAt: new Date(), savedBy: username });
};

export const broadcastHistoryUpdated = (roomId) => {
  if (io) io.to(roomId).emit("history-updated");
};

// ---------- setup ----------

export const initSocket = (httpServer) => {
  io = new Server(httpServer, {
    cors: { origin: env.clientUrls, credentials: true },
    maxHttpBufferSize: 2 * 1024 * 1024, // 2 MB (code and whiteboard changes)
  });

  // Tell everyone in a room when the code has been saved to MongoDB.
  setOnCodeSaved((roomId, info) => io.to(roomId).emit("code-saved", info));

  // Socket.IO authentication middleware: every connection must carry a valid JWT,
  // either in the HTTP-only cookie (browser) or in handshake.auth.token (other clients).
  io.use((socket, next) => {
    try {
      const cookies = parseCookie(socket.handshake.headers.cookie || "");
      const token = cookies[AUTH_COOKIE_NAME] || socket.handshake.auth?.token;
      if (!token) return next(new Error("Not authenticated"));
      socket.data.user = verifyAuthToken(token);
      return next();
    } catch {
      return next(new Error("Session expired. Please sign in again."));
    }
  });

  io.on("connection", (socket) => {
    const user = socket.data.user;

    socket.on("join", async ({ roomId } = {}, ack = () => {}) => {
      try {
        if (!isValidRoomId(roomId)) return ack({ ok: false, error: "Invalid room ID" });

        const room = await Room.findOne({ roomId }).select("members name");
        if (!room) return ack({ ok: false, error: "Room not found" });

        // Room access check: only members may connect. Joining happens over REST first.
        const member = room.getMember(user.id);
        if (!member) return ack({ ok: false, error: "You are not a member of this room" });

        // Keep the stored member name/picture in sync with the latest profile.
        if (member.username !== user.username || member.profilePic !== user.profilePic) {
          await Room.updateOne(
            { roomId, "members.userId": user.id },
            { $set: { "members.$.username": user.username, "members.$.profilePic": user.profilePic } }
          );
        }

        if (socket.data.roomId && socket.data.roomId !== roomId) {
          return ack({ ok: false, error: "This connection is already in another room" });
        }

        // Join the Socket.IO room before loading the state, so the room is never
        // unloaded from memory while this user is connecting.
        socket.data.roomId = roomId;
        socket.data.role = member.role;
        socket.join(roomId);

        const state = await getRoomState(roomId);
        if (!state) {
          socket.leave(roomId);
          socket.data.roomId = null;
          return ack({ ok: false, error: "Room not found" });
        }

        // Send the current state only to the user who joined.
        socket.emit("sync-changes", {
          roomData: {
            code: state.code,
            language: state.language,
            whiteboard: state.whiteboard,
            lastSavedAt: state.lastSavedAt,
          },
          role: member.role,
        });

        const isNewUserInRoom = !userHasOtherSockets(roomId, user.id, socket.id);
        io.to(roomId).emit("joined", {
          clients: getAllClients(roomId),
          username: user.username,
          userId: user.id,
          socketId: socket.id,
          isNewUserInRoom,
        });

        return ack({ ok: true, role: member.role });
      } catch (error) {
        console.error("[collaboration-service] join error:", error.message);
        return ack({ ok: false, error: "Could not join the room" });
      }
    });

    socket.on("code-change", ({ roomId, code } = {}) => {
      if (!canAct(socket, roomId, { needsEdit: true })) return;
      if (typeof code !== "string" || code.length > MAX_CODE_LENGTH) {
        socket.emit("room-error", { message: "The code is too large to sync." });
        return;
      }
      updateCode(roomId, code, user);
      socket.in(roomId).emit("code-change", { code });
    });

    socket.on("language-change", ({ roomId, language } = {}) => {
      if (!canAct(socket, roomId, { needsEdit: true })) return;
      if (!SUPPORTED_LANGUAGES.includes(language)) return;
      updateLanguage(roomId, language, user);
      socket.in(roomId).emit("language-change", { language, username: user.username });
    });

    // Live cursors: tells the others where this user's cursor (and selection) is.
    // Viewers share their cursor too, so everyone can see what they are looking at.
    // Nothing is saved; the event is only relayed.
    socket.on("cursor-move", ({ roomId, position, selection } = {}) => {
      if (!canAct(socket, roomId) || !isValidCursorPosition(position)) return;
      socket.to(roomId).emit("cursor-move", {
        socketId: socket.id,
        userId: user.id,
        username: user.username,
        position: { lineNumber: position.lineNumber, column: position.column },
        selection: isValidCursorSelection(selection)
          ? {
              startLineNumber: selection.startLineNumber,
              startColumn: selection.startColumn,
              endLineNumber: selection.endLineNumber,
              endColumn: selection.endColumn,
            }
          : null,
      });
    });

    socket.on("message", async ({ roomId, message } = {}) => {
      try {
        if (!canAct(socket, roomId)) return;
        const content = typeof message === "string" ? message.trim() : "";
        if (!content || content.length > MAX_MESSAGE_LENGTH) return;
        if (await isChatRateLimited(user.id)) {
          socket.emit("room-error", { message: "You are sending messages too quickly." });
          return;
        }

        const savedMessage = await Message.create({
          roomId,
          senderId: user.id,
          senderName: user.username,
          senderPic: user.profilePic,
          content,
        });
        io.in(roomId).emit("message", savedMessage.toClientJSON());
      } catch (error) {
        console.error("[collaboration-service] message error:", error.message);
      }
    });

    socket.on("delete-message", async ({ roomId, messageId } = {}) => {
      try {
        if (!canAct(socket, roomId) || typeof messageId !== "string" || !/^[a-f0-9]{24}$/.test(messageId)) return;
        const message = await Message.findOne({ _id: messageId, roomId });
        if (!message) return;
        // Users can delete their own messages; the owner can delete any message.
        if (message.senderId !== user.id && socket.data.role !== "owner") {
          socket.emit("room-error", { message: "You can only delete your own messages." });
          return;
        }
        await message.deleteOne();
        io.in(roomId).emit("message-deleted", { messageId });
      } catch (error) {
        console.error("[collaboration-service] delete-message error:", error.message);
      }
    });

    socket.on("canvas-change", ({ roomId, newChanges } = {}) => {
      if (!canAct(socket, roomId, { needsEdit: true })) return;
      if (!Array.isArray(newChanges) || newChanges.length === 0) return;
      applyWhiteboardChanges(roomId, newChanges, user);
      socket.in(roomId).emit("canvas-change", { username: user.username, newChanges });
    });

    // Handles closing the tab, network loss and explicit disconnects.
    socket.on("disconnecting", () => {
      const roomId = socket.data.roomId;
      if (!roomId) return;

      const userLeft = !userHasOtherSockets(roomId, user.id, socket.id);
      socket.to(roomId).emit("disconnected", {
        socketId: socket.id,
        userId: user.id,
        username: user.username,
        userLeft,
      });

      // Once the socket has fully left, save and unload the room if it is empty.
      const isRoomEmpty = () => {
        const roomSockets = io.sockets.adapter.rooms.get(roomId);
        return !roomSockets || roomSockets.size === 0;
      };
      setTimeout(() => {
        if (isRoomEmpty()) {
          releaseRoom(roomId, isRoomEmpty).catch((error) => console.error("[collaboration-service] releaseRoom error:", error.message));
        }
      }, 1000);
    });
  });

  return io;
};
