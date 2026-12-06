import { MAX_CODE_LENGTH, MAX_STDIN_LENGTH, SUPPORTED_LANGUAGES } from "../config/languages.js";
import { executeCode } from "../services/onlineCompiler.service.js";

// Checks the request before any limit is counted, so invalid requests do not use up runs.
export const validateRunRequest = (req, res, next) => {
  const { language, code, stdin = "" } = req.body || {};

  if (!SUPPORTED_LANGUAGES.includes(language)) {
    return res.status(400).json({ error: "Unsupported language" });
  }
  if (typeof code !== "string" || !code.trim()) {
    return res.status(400).json({ error: "Code is required" });
  }
  if (code.length > MAX_CODE_LENGTH) {
    return res.status(413).json({ error: `Code is too large (max ${MAX_CODE_LENGTH / 1024} KB)` });
  }
  if (typeof stdin !== "string" || stdin.length > MAX_STDIN_LENGTH) {
    return res.status(413).json({ error: `Input is too large (max ${MAX_STDIN_LENGTH / 1024} KB)` });
  }
  return next();
};

// POST /api/execute  { language, code, stdin? }
export const runCode = async (req, res) => {
  const { language, code, stdin = "" } = req.body;

  try {
    const result = await executeCode({ language, code, stdin });
    return res.status(200).json(result);
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ error: error.message });
    }
    console.error("[execution-service] execute error:", error.message);
    return res.status(502).json({ error: `Code execution failed: ${error.message}` });
  }
};
