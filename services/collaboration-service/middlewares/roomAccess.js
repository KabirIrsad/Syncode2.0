import Room from "../models/room.model.js";
import { isValidRoomId } from "../utils/validators.js";

// Loads the room from :id and attaches it (and the current user's membership) to the request.
export const loadRoom = async (req, res, next) => {
  try {
    const roomId = req.params.id;
    if (!isValidRoomId(roomId)) return res.status(400).json({ error: "Invalid room ID" });

    const room = await Room.findOne({ roomId });
    if (!room) return res.status(404).json({ error: "Room not found" });

    req.room = room;
    req.member = room.getMember(req.user.id);
    return next();
  } catch (error) {
    console.error("[collaboration-service] loadRoom error:", error.message);
    return res.status(500).json({ error: "Internal server error" });
  }
};

// Only lets members with one of the given roles continue.
// Example: requireRole("owner") or requireRole("owner", "editor").
export const requireRole = (...allowedRoles) => (req, res, next) => {
  if (!req.member) return res.status(403).json({ error: "You are not a member of this room" });
  if (allowedRoles.length > 0 && !allowedRoles.includes(req.member.role)) {
    return res.status(403).json({ error: "You do not have permission to do this" });
  }
  return next();
};

export const requireMember = requireRole();
