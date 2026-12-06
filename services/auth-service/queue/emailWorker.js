// The email worker (BullMQ): takes jobs from the "emails" queue and sends them by SMTP.
// It runs inside auth-service (no extra container), two emails at a time.
// While Redis is down it simply waits and continues when Redis is back.

import { Worker } from "bullmq";
import env from "../config/env.js";
import Otp from "../models/otp.model.js";
import { sendOTPEmail } from "../utils/mailer.js";
import { hashOTP } from "../utils/otp.js";
import { EMAIL_QUEUE_NAME, withTimeout } from "./queueConfig.js";

const LOG = "[auth-service]";

let worker = null;

export const startEmailWorker = () => {
  if (!env.redisUrl) return;

  worker = new Worker(EMAIL_QUEUE_NAME, ({ data }) => sendOTPEmail(data.email, data.otp, data.expiryMinutes), {
    // BullMQ workers need maxRetriesPerRequest: null (they wait for new jobs).
    connection: { url: env.redisUrl, maxRetriesPerRequest: null },
    concurrency: 2,
  });
  worker.on("error", () => {}); // connection errors are already reported by redis/client.js

  worker.on("failed", async (job, error) => {
    if (!job) return;
    const { email, otp } = job.data;
    if (job.attemptsMade < job.opts.attempts) {
      console.warn(`${LOG} Email to ${email} failed (try ${job.attemptsMade}), retrying: ${error.message}`);
      return;
    }
    console.error(`${LOG} Email to ${email} failed after ${job.attemptsMade} tries: ${error.message}`);
    // The code never arrived: delete it so the user can ask for a new one right away
    // (only if it is still the newest code for this email).
    await Otp.deleteOne({ email, hashedOTP: hashOTP(email, otp) }).catch(() => {});
  });
};

// Lets the worker finish the emails it is sending (at most 10 s), then disconnects.
export const closeEmailWorker = () => withTimeout(worker?.close(), 10000).catch(() => {});
