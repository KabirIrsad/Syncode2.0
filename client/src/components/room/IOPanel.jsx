import { AlertTriangle, CheckCircle2, Clock, Copy, Eraser, XCircle } from "lucide-react";
import { useToast } from "../../context/ToastContext";
import { copyToClipboard } from "../../utils/clipboard";
import Spinner from "../ui/Spinner";

const STATUS = {
  success: { label: "Success", icon: CheckCircle2, className: "text-emerald-800" },
  compile_error: { label: "Compilation error", icon: XCircle, className: "text-red-700" },
  runtime_error: { label: "Runtime error", icon: XCircle, className: "text-red-700" },
  timeout: { label: "Time limit exceeded", icon: Clock, className: "text-amber-800" },
  error: { label: "Error", icon: AlertTriangle, className: "text-red-700" },
};

const PanelTitle = ({ children, right }) => (
  <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-neutral-200 px-3">
    <span className="eyebrow">{children}</span>
    {right}
  </div>
);

// Custom input (stdin) on the left, program output on the right.
const IconAction = ({ label, icon: Icon, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    title={label}
    aria-label={label}
    className="rounded p-1 text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-400"
  >
    <Icon className="h-3.5 w-3.5" />
  </button>
);

const IOPanel = ({ stdin, onStdinChange, isRunning, result, onClear, runShortcut = "Ctrl ⏎" }) => {
  const toast = useToast();
  const status = result ? STATUS[result.status] || STATUS.error : null;
  const outputText = result ? [result.stdout, result.stderr].filter(Boolean).join("\n") : "";

  const copyOutput = async () => {
    const copied = await copyToClipboard(outputText);
    if (copied) toast.success("Output copied");
    else toast.error("Could not copy the output");
  };

  return (
    <div className="grid h-full min-h-0 grid-cols-1 divide-y divide-neutral-200 bg-[#fffefb] sm:grid-cols-[2fr_3fr] sm:divide-x sm:divide-y-0">
      <div className="flex min-h-0 flex-col">
        <PanelTitle
          right={stdin && <IconAction label="Clear input" icon={Eraser} onClick={() => onStdinChange("")} />}
        >
          Input
        </PanelTitle>
        <textarea
          value={stdin}
          onChange={(event) => onStdinChange(event.target.value)}
          placeholder="Program input (stdin)..."
          spellCheck={false}
          className="min-h-0 flex-1 resize-none bg-transparent p-3 font-mono text-[14.5px] text-neutral-800 placeholder:text-neutral-400 focus:outline-none"
        />
      </div>

      <div className="flex min-h-0 flex-col">
        <PanelTitle
          right={
            result &&
            !isRunning && (
              <span className="flex items-center gap-3 font-mono text-[12.5px] text-neutral-500">
                {typeof result.durationMs === "number" && <span>{result.durationMs} ms</span>}
                {result.exitCode !== null && result.exitCode !== undefined && <span>exit {result.exitCode}</span>}
                <span className={`inline-flex items-center gap-1 font-medium ${status.className}`}>
                  <status.icon className="h-3.5 w-3.5" /> {status.label}
                </span>
                <span className="flex items-center">
                  {outputText && <IconAction label="Copy output" icon={Copy} onClick={copyOutput} />}
                  {onClear && <IconAction label="Clear output" icon={Eraser} onClick={onClear} />}
                </span>
              </span>
            )
          }
        >
          Output
        </PanelTitle>
        <div className="min-h-0 flex-1 overflow-auto p-3 font-mono text-[14.5px]">
          {isRunning ? (
            <span className="flex items-center gap-2 text-neutral-500">
              <Spinner className="h-4 w-4" /> Running...
            </span>
          ) : !result ? (
            <span className="text-neutral-400">
              Click Run or press{" "}
              <kbd className="rounded border border-neutral-300 bg-white px-1 py-px text-[12.5px] text-neutral-600">{runShortcut}</kbd> to see
              the output here.
            </span>
          ) : (
            <>
              {result.stdout && <pre className="whitespace-pre-wrap break-words text-neutral-800">{result.stdout}</pre>}
              {result.stderr && <pre className="whitespace-pre-wrap break-words text-red-700">{result.stderr}</pre>}
              {!result.stdout && !result.stderr && <span className="text-neutral-400">Program finished with no output.</span>}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default IOPanel;
