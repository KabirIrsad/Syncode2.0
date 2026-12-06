import express from "express";
import { runCode, validateRunRequest } from "../controllers/execute.controller.js";
import requireAuth from "../middlewares/requireAuth.js";
import { concurrentRunsLimiter, runsPerMinuteLimiter } from "../middlewares/runLimits.js";

const router = express.Router();

// Order matters: who is it -> is the request valid -> runs this minute -> runs at once -> run.
router.post("/", requireAuth, validateRunRequest, runsPerMinuteLimiter, concurrentRunsLimiter, runCode);

export default router;
