// Settings shared by the email queue and its worker.

export const EMAIL_QUEUE_NAME = "emails";

// Rejects if the promise takes longer than `ms` (so a slow Redis never blocks a request).
export const withTimeout = (promise, ms) =>
  Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), ms).unref())]);
