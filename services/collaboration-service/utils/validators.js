import { JOINABLE_ROLES } from "../config/constants.js";

export const ROOM_ID_REGEX = /^[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}$/;

export const isValidRoomId = (roomId) => typeof roomId === "string" && ROOM_ID_REGEX.test(roomId);

export const validateRoomName = (name) => {
  if (typeof name !== "string" || !name.trim()) return "Room name is required";
  if (name.trim().length > 60) return "Room name must be at most 60 characters";
  return null;
};

export const validateVisibility = (visibility) => {
  if (!["public", "private"].includes(visibility)) return "Visibility must be 'public' or 'private'";
  return null;
};

export const validateJoinableRole = (role) => {
  if (!JOINABLE_ROLES.includes(role)) return "Role must be 'editor' or 'viewer'";
  return null;
};
