import { CURSOR_COLORS } from "../../utils/cursorColors";

// A small, static drawing of the editor with two people's cursors —
// it shows what Syncode does without a screenshot. Purely decorative.
const LINES = [
  [["kw", "function"], ["", " merge(a, b) {"]],
  [["cm", "  // sorted halves in, sorted out"]],
  [["kw", "  const"], ["", " out = [];"]],
  [["kw", "  while"], ["", " (a.length && b.length)"]],
  [["", "    out.push(a[0] < b[0] ? a.shift() : b.shift());"]],
  [["kw", "  return"], ["", " [...out, ...a, ...b];"]],
  [["", "}"]],
];

const TOKEN_CLASS = { kw: "text-accent-700", cm: "italic text-neutral-400", "": "text-neutral-800" };

// Where the two pretend collaborators are: line index, column (in characters) and colour.
const CURSORS = [
  { name: "maya", line: 1, column: 33, color: CURSOR_COLORS[1] },
  { name: "theo", line: 5, column: 22, color: CURSOR_COLORS[2] },
];

const EditorSketch = () => (
  <div aria-hidden="true" className="w-full max-w-[560px] select-none rounded-xl border border-neutral-900 bg-white shadow-block-lg">
    <div className="flex items-center justify-between border-b border-neutral-200 px-4 py-2.5">
      <span className="flex items-center gap-3">
        <span className="flex gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-neutral-200" />
          <span className="h-2.5 w-2.5 rounded-full bg-neutral-200" />
          <span className="h-2.5 w-2.5 rounded-full bg-neutral-200" />
        </span>
        <span className="font-mono text-[13.5px] text-neutral-500">merge.js</span>
      </span>
      <span className="flex -space-x-1">
        {CURSORS.map((cursor) => (
          <span
            key={cursor.name}
            className="flex h-7 w-7 items-center justify-center rounded-full font-mono text-[12px] font-medium ring-2 ring-white"
            style={{ backgroundColor: `${cursor.color}1f`, color: cursor.color }}
          >
            {cursor.name[0].toUpperCase()}
          </span>
        ))}
      </span>
    </div>
    <pre className="overflow-hidden py-4 font-mono text-[15px] leading-[26px]">
      {LINES.map((tokens, lineIndex) => {
        const cursor = CURSORS.find((item) => item.line === lineIndex);
        return (
          <div key={lineIndex} className="relative flex">
            <span className="w-11 shrink-0 pr-4 text-right text-neutral-300">{lineIndex + 1}</span>
            <span className="whitespace-pre">
              {tokens.map(([type, text], tokenIndex) => (
                <span key={tokenIndex} className={TOKEN_CLASS[type]}>
                  {text}
                </span>
              ))}
            </span>
            {cursor && (
              <span className="absolute top-0 h-[26px] w-[2px]" style={{ left: `calc(2.75rem + ${cursor.column}ch)`, backgroundColor: cursor.color }}>
                <span
                  className="absolute bottom-full left-[-1px] whitespace-nowrap rounded-[3px] rounded-bl-none px-1.5 font-sans text-[12.5px] font-medium leading-[16px] text-white"
                  style={{ backgroundColor: cursor.color }}
                >
                  {cursor.name}
                </span>
              </span>
            )}
          </div>
        );
      })}
    </pre>
  </div>
);

export default EditorSketch;
