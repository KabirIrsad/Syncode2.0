import { DEFAULT_CODE, MAX_MEMBERS_PER_ROOM } from "../config/constants.js";
import CodeSnapshot from "../models/codeSnapshot.model.js";
import Message from "../models/message.model.js";
import Room from "../models/room.model.js";
import WhiteboardSnapshot from "../models/whiteboardSnapshot.model.js";
import { discardRoom } from "../services/roomState.service.js";
import { closeLiveRoom, removeLiveUser, updateLiveRole } from "../socket/index.js";
import { generateInviteCode, generateRoomId } from "../utils/ids.js";
import { validateJoinableRole, validateRoomName, validateVisibility } from "../utils/validators.js";

const handleError = (res, label, error) => {
  console.error(`[collaboration-service] ${label} error:`, error.message);
  return res.status(500).json({ error: "Internal server error" });
};

const memberFromUser = (user, role) => ({
  userId: user.id,
  username: user.username,
  profilePic: user.profilePic,
  role,
  joinedAt: new Date(),
});

// POST /api/rooms
export const createRoom = async (req, res) => {
  try {
    const { name, visibility = "private", defaultRole = "editor" } = req.body || {};
    const validationError = validateRoomName(name) || validateVisibility(visibility) || validateJoinableRole(defaultRole);
    if (validationError) return res.status(400).json({ error: validationError });

    // Room IDs are random; retry in the very unlikely case of a collision.
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const room = await Room.create({
          roomId: generateRoomId(),
          name: name.trim(),
          ownerId: req.user.id,
          members: [memberFromUser(req.user, "owner")],
          visibility,
          defaultRole,
          inviteCode: generateInviteCode(),
          code: DEFAULT_CODE,
        });
        return res.status(201).json({ room: room.toClientJSON(req.user.id) });
      } catch (error) {
        if (error.code !== 11000) throw error;
      }
    }
    return res.status(500).json({ error: "Could not create a room, please try again" });
  } catch (error) {
    return handleError(res, "createRoom", error);
  }
};

// GET /api/rooms — rooms the current user is a member of.
export const listMyRooms = async (req, res) => {
  try {
    const rooms = await Room.find({ "members.userId": req.user.id })
      .sort({ updatedAt: -1 })
      .limit(100)
      .select("-code");
    return res.status(200).json({ rooms: rooms.map((room) => room.toClientJSON(req.user.id)) });
  } catch (error) {
    return handleError(res, "listMyRooms", error);
  }
};

// GET /api/rooms/:id
export const getRoom = (req, res) => {
  const { room, member } = req;
  // Non-members only see a small preview, and only for public rooms.
  if (!member) {
    if (room.visibility !== "public") {
      return res.status(403).json({ error: "This room is private. Ask the owner for an invite link." });
    }
    return res.status(200).json({
      room: { roomId: room.roomId, name: room.name, visibility: room.visibility, memberCount: room.members.length, isMember: false, myRole: null },
    });
  }
  return res.status(200).json({ room: room.toClientJSON(req.user.id) });
};

// POST /api/rooms/:id/join  { inviteCode? }
export const joinRoom = async (req, res) => {
  try {
    const { room, member } = req;
    if (member) return res.status(200).json({ room: room.toClientJSON(req.user.id), alreadyMember: true });

    const inviteCode = req.body?.inviteCode;
    const hasValidInvite = typeof inviteCode === "string" && inviteCode === room.inviteCode;

    if (room.visibility === "private" && !hasValidInvite) {
      return res.status(403).json({ error: "This room is private. You need a valid invite link to join." });
    }
    if (room.members.length >= MAX_MEMBERS_PER_ROOM) {
      return res.status(403).json({ error: "This room is full." });
    }

    // Atomic update: the $ne condition prevents adding the same user twice.
    const updatedRoom = await Room.findOneAndUpdate(
      { roomId: room.roomId, "members.userId": { $ne: req.user.id } },
      { $push: { members: memberFromUser(req.user, room.defaultRole) } },
      { new: true }
    );
    const finalRoom = updatedRoom || (await Room.findOne({ roomId: room.roomId }));
    return res.status(200).json({ room: finalRoom.toClientJSON(req.user.id), alreadyMember: false });
  } catch (error) {
    return handleError(res, "joinRoom", error);
  }
};

// POST /api/rooms/:id/invite  { regenerate? } — returns the invitation link.
export const getInvite = async (req, res) => {
  try {
    const { room } = req;
    if (req.body?.regenerate === true) {
      if (req.member.role !== "owner") {
        return res.status(403).json({ error: "Only the owner can reset the invite link" });
      }
      room.inviteCode = generateInviteCode();
      await room.save();
    }
    const baseUrl = req.get("origin") && req.app.get("allowedOrigins").includes(req.get("origin"))
      ? req.get("origin")
      : req.app.get("allowedOrigins")[0];
    return res.status(200).json({
      inviteCode: room.inviteCode,
      inviteLink: `${baseUrl}/join/${room.roomId}?code=${room.inviteCode}`,
      defaultRole: room.defaultRole,
    });
  } catch (error) {
    return handleError(res, "getInvite", error);
  }
};

// PATCH /api/rooms/:id  { name?, visibility?, defaultRole? } — owner only.
export const updateRoom = async (req, res) => {
  try {
    const { name, visibility, defaultRole } = req.body || {};
    if (name !== undefined) {
      const error = validateRoomName(name);
      if (error) return res.status(400).json({ error });
      req.room.name = name.trim();
    }
    if (visibility !== undefined) {
      const error = validateVisibility(visibility);
      if (error) return res.status(400).json({ error });
      req.room.visibility = visibility;
    }
    if (defaultRole !== undefined) {
      const error = validateJoinableRole(defaultRole);
      if (error) return res.status(400).json({ error });
      req.room.defaultRole = defaultRole;
    }
    await req.room.save();
    return res.status(200).json({ room: req.room.toClientJSON(req.user.id) });
  } catch (error) {
    return handleError(res, "updateRoom", error);
  }
};

// DELETE /api/rooms/:id — owner only. Removes the room and all of its data.
export const deleteRoom = async (req, res) => {
  try {
    const roomId = req.room.roomId;
    closeLiveRoom(roomId);
    discardRoom(roomId);
    await Promise.all([
      Room.deleteOne({ roomId }),
      Message.deleteMany({ roomId }),
      CodeSnapshot.deleteMany({ roomId }),
      WhiteboardSnapshot.deleteOne({ roomId }),
    ]);
    return res.status(200).json({ message: "Room deleted" });
  } catch (error) {
    return handleError(res, "deleteRoom", error);
  }
};

// PATCH /api/rooms/:id/members/:userId  { role } — owner only.
export const updateMemberRole = async (req, res) => {
  try {
    const { userId } = req.params;
    const { role } = req.body || {};
    const roleError = validateJoinableRole(role);
    if (roleError) return res.status(400).json({ error: roleError });

    const target = req.room.getMember(userId);
    if (!target) return res.status(404).json({ error: "Member not found" });
    if (target.role === "owner") return res.status(400).json({ error: "The owner's role cannot be changed" });

    target.role = role;
    await req.room.save();
    updateLiveRole(req.room.roomId, userId, role);
    return res.status(200).json({ room: req.room.toClientJSON(req.user.id) });
  } catch (error) {
    return handleError(res, "updateMemberRole", error);
  }
};

// DELETE /api/rooms/:id/members/:userId — the owner removes someone, or a member leaves ("me").
export const removeMember = async (req, res) => {
  try {
    const userId = req.params.userId === "me" ? req.user.id : req.params.userId;
    const isLeaving = userId === req.user.id;

    if (!isLeaving && req.member.role !== "owner") {
      return res.status(403).json({ error: "Only the owner can remove participants" });
    }

    const target = req.room.getMember(userId);
    if (!target) return res.status(404).json({ error: "Member not found" });
    if (target.role === "owner") {
      return res.status(400).json({ error: "The owner cannot leave the room. Delete the room instead." });
    }

    await Room.updateOne({ roomId: req.room.roomId }, { $pull: { members: { userId } } });
    removeLiveUser(req.room.roomId, userId);
    return res.status(200).json({ message: isLeaving ? "You left the room" : "Participant removed" });
  } catch (error) {
    return handleError(res, "removeMember", error);
  }
};
