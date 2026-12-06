// Runs code on onlinecompiler.io (POST /api/run-code-sync/). User code is NEVER executed
// inside this Node.js process: onlinecompiler.io runs it in its own sandbox
// (no network, up to 30 s and 512 MB per run, 64 KB of output per stream).

import env from "../config/env.js";
import { COMPILERS } from "../config/languages.js";

// The API stops a run after 30 s; allow time for queueing and compiling on top.
const REQUEST_TIMEOUT_MS = 45 * 1000;

// Exit codes the sandbox uses when it stops a program.
const EXIT_TIME_LIMIT = 124;
const EXIT_MESSAGES = {
  124: "Time limit reached.",
  137: "Stopped: memory limit reached.",
  139: "Segmentation fault.",
  153: "Stopped: too much output.",
  71: "Stopped: too many processes.",
};

// An error with the HTTP status the execution service should answer with.
export class RunnerError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

const secondsToMs = (value) => {
  const seconds = Number(value);
  return Number.isFinite(seconds) ? Math.round(seconds * 1000) : null;
};

// Turns the API's answer into the result format the website's Output panel expects:
// { status, language, version, stdout, stderr, output, exitCode, signal, durationMs }
const formatResult = (data, language, compiler, elapsedMs) => {
  const exitCode = typeof data.exit_code === "number" ? data.exit_code : null;
  const apiStatus = String(data.status || "").toLowerCase();

  let status = "success";
  if (exitCode === EXIT_TIME_LIMIT || /time/.test(apiStatus)) status = "timeout";
  else if (/compil/.test(apiStatus)) status = "compile_error";
  else if ((exitCode !== null && exitCode !== 0) || data.signal || (apiStatus && apiStatus !== "success")) status = "runtime_error";

  const stdout = data.output || "";
  let stderr = data.error || "";
  if (EXIT_MESSAGES[exitCode] && !stderr.includes(EXIT_MESSAGES[exitCode])) {
    stderr = [stderr, EXIT_MESSAGES[exitCode]].filter(Boolean).join("\n");
  }
  if (data.truncated === true) stderr = [stderr, "(Output was cut off at 64 KB.)"].filter(Boolean).join("\n");

  return {
    status,
    language,
    version: compiler,
    stdout,
    stderr,
    output: stdout + stderr,
    exitCode,
    signal: data.signal ?? null,
    durationMs: secondsToMs(data.total) ?? secondsToMs(data.time) ?? elapsedMs,
  };
};

// Maps an error answer from the API to a clear message.
const errorFromResponse = (status, data) => {
  const apiMessage = typeof data?.error === "string" ? data.error : typeof data?.detail === "string" ? data.detail : "";
  if (status === 401 || status === 403 || (status === 404 && /api key/i.test(apiMessage))) {
    console.error("[execution-service] onlinecompiler.io rejected the API key (check ONLINECOMPILER_API_KEY)");
    return new RunnerError(503, "Code execution is not configured correctly on the server.");
  }
  if (status === 429) {
    return new RunnerError(429, `The code runner's limit was reached: ${apiMessage || "too many runs. Try again shortly."}`);
  }
  if (status === 413) return new RunnerError(413, "The code or input is too large for the code runner.");
  if (status === 400) return new RunnerError(400, apiMessage || "The code runner could not accept this request.");
  console.error(`[execution-service] onlinecompiler.io answered ${status}: ${apiMessage}`);
  return new RunnerError(502, "The code runner had a problem. Please try again in a moment.");
};

export const executeCode = async ({ language, code, stdin }) => {
  if (!env.onlineCompilerApiKey) {
    throw new RunnerError(503, "Code execution is not configured (ONLINECOMPILER_API_KEY is missing).");
  }

  const compiler = COMPILERS[language];
  const startedAt = Date.now();

  let response;
  try {
    response = await fetch(`${env.onlineCompilerApiUrl}/api/run-code-sync/`, {
      method: "POST",
      headers: {
        Authorization: env.onlineCompilerApiKey,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      // Line endings normalised to \n, as the API expects.
      body: JSON.stringify({ compiler, code: code.replace(/\r\n?/g, "\n"), input: (stdin || "").replace(/\r\n?/g, "\n") }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    if (error.name === "TimeoutError") throw new RunnerError(504, "The code runner took too long to respond.");
    throw new RunnerError(503, "The code runner is not available right now. Please try again later.");
  }

  const data = await response.json().catch(() => null);
  if (!response.ok) throw errorFromResponse(response.status, data);
  if (!data || typeof data !== "object") throw new RunnerError(502, "The code runner sent an unexpected answer.");

  return formatResult(data, language, compiler, Date.now() - startedAt);
};
