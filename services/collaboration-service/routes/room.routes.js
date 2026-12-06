import express from "express";
import { getCode, getHistory, getMessages, restoreVersion, saveVersion } from "../controllers/content.controller.js";
import {
  createRoom,
  deleteRoom,
  getInvite,
  getRoom,
  joinRoom,
  listMyRooms,
  removeMember,
  updateMemberRole,
  updateRoom,
} from "../controllers/room.controller.js";
import requireAuth from "../middlewares/requireAuth.js";
import { loadRoom, requireMember, requireRole } from "../middlewares/roomAccess.js";

const router = express.Router();

router.use(requireAuth);

router.post("/", createRoom);
router.get("/", listMyRooms);

router.get("/:id", loadRoom, getRoom);
router.patch("/:id", loadRoom, requireRole("owner"), updateRoom);
router.delete("/:id", loadRoom, requireRole("owner"), deleteRoom);

router.post("/:id/join", loadRoom, joinRoom);
router.post("/:id/invite", loadRoom, requireRole("owner", "editor"), getInvite);

router.patch("/:id/members/:userId", loadRoom, requireRole("owner"), updateMemberRole);
router.delete("/:id/members/:userId", loadRoom, requireMember, removeMember);

router.get("/:id/messages", loadRoom, requireMember, getMessages);
router.get("/:id/code", loadRoom, requireMember, getCode);
router.get("/:id/history", loadRoom, requireMember, getHistory);
router.post("/:id/history", loadRoom, requireRole("owner", "editor"), saveVersion);
router.post("/:id/history/:snapshotId/restore", loadRoom, requireRole("owner", "editor"), restoreVersion);

export default router;
