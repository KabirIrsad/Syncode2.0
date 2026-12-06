import { useState } from "react";
import { executionApi, getErrorMessage } from "../services/api";

// Sends code to the execution service, which runs it on onlinecompiler.io.
const useRunCode = () => {
  const [isRunning, setIsRunning] = useState(false);
  const [result, setResult] = useState(null);

  const runCode = async ({ language, code, stdin }) => {
    setIsRunning(true);
    try {
      const { data } = await executionApi.post("", { language, code, stdin });
      setResult(data);
    } catch (error) {
      setResult({ status: "error", stderr: getErrorMessage(error, "Code execution failed."), stdout: "", output: "" });
    } finally {
      setIsRunning(false);
    }
  };

  return { isRunning, result, runCode, clearResult: () => setResult(null) };
};

export default useRunCode;
