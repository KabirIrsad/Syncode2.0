// Email queue (BullMQ): sign-in code emails become jobs, sent by emailWorker.js with
// 3 tries (retry after 2 s, then 4 s). If Redis is unavailable the email is sent
// directly. Jobs hold the code, so they are deleted as soon as they finish.

import { Queue } from "bullmq";
import env from "../config/env.js";
import { isRedisReady } from "../redis/client.js";
import { sendOTPEmail } from "../utils/mailer.js";
import { EMAIL_QUEUE_NAME, withTimeout } from "./queueConfig.js";

const ADD_TIMEOUT_MS = 1000;

let queue = null;

export const startEmailQueue = () => {
  if (!env.redisUrl) return;

  // The queue only adds jobs: fail fast instead of waiting while Redis is down.
  queue = new Queue(EMAIL_QUEUE_NAME, {
    connection: { url: env.redisUrl, enableOfflineQueue: false },
    defaultJobOptions: {
      attempts: 3,
      backoff: { type: "exponential", delay: 2000 },
      removeOnComplete: true,
      removeOnFail: true,
    },
  });
  queue.on("error", () => {}); // connection errors are already reported by redis/client.js
};

// Queues the email. Falls back to sending it directly (and waiting) if Redis is not available.
// Returns "queued" or "sent". Throws only if a direct send fails.
export const addOTPEmail = async (email, otp, expiryMinutes) => {
  if (queue && isRedisReady()) {
    try {
      await withTimeout(queue.add("otp", { email, otp, expiryMinutes }), ADD_TIMEOUT_MS);
      return "queued";
    } catch (error) {
      console.warn(`[auth-service] Could not queue the email (${error.message}), sending it directly.`);
    }
  }

  await sendOTPEmail(email, otp, expiryMinutes);
  return "sent";
};

// For /health: the number of emails waiting to be sent.
export const getEmailQueueStatus = async () => {
  if (!queue || !isRedisReady()) return "direct (Redis unavailable)";
  try {
    const counts = await withTimeout(queue.getJobCounts("waiting", "active", "delayed"), 500);
    return { waiting: counts.waiting, sending: counts.active, retrying: counts.delayed };
  } catch {
    return "unknown";
  }
};

export const closeEmailQueue = () => withTimeout(queue?.close(), 2000).catch(() => {});
