// Bundle the Monaco editor with the app instead of loading it from a CDN at runtime.
// This way the editor also works offline and behind networks that block CDNs.
import { loader } from "@monaco-editor/react";
import * as monaco from "monaco-editor";
import EditorWorker from "monaco-editor/esm/vs/editor/editor.worker?worker";
import JsonWorker from "monaco-editor/esm/vs/language/json/json.worker?worker";
import TypeScriptWorker from "monaco-editor/esm/vs/language/typescript/ts.worker?worker";

self.MonacoEnvironment = {
  getWorker(_workerId, label) {
    if (label === "typescript" || label === "javascript") return new TypeScriptWorker();
    if (label === "json") return new JsonWorker();
    return new EditorWorker();
  },
};

loader.config({ monaco });

// A light editor theme that matches the app: warm paper background, quiet greys,
// keywords in the accent colour.
monaco.editor.defineTheme("syncode-paper", {
  base: "vs",
  inherit: true,
  rules: [
    { token: "comment", foreground: "a39d91", fontStyle: "italic" },
    { token: "keyword", foreground: "b5340c" },
    { token: "string", foreground: "3f6b2a" },
    { token: "number", foreground: "7a4b9c" },
    { token: "type", foreground: "1d5c86" },
    { token: "type.identifier", foreground: "1d5c86" },
    { token: "delimiter", foreground: "78736a" },
  ],
  colors: {
    "editor.background": "#fffefb",
    "editor.foreground": "#1b1a17",
    "editor.lineHighlightBackground": "#f7f5f0",
    "editor.lineHighlightBorder": "#00000000",
    "editor.selectionBackground": "#e3dfd5",
    "editor.inactiveSelectionBackground": "#efece5",
    "editorCursor.foreground": "#f4511e",
    "editorLineNumber.foreground": "#cfc9bd",
    "editorLineNumber.activeForeground": "#1b1a17",
    "editorIndentGuide.background1": "#efece5",
    "editorIndentGuide.activeBackground1": "#cfc9bd",
    "editorWidget.background": "#fffefb",
    "editorWidget.border": "#1b1a17",
    "scrollbarSlider.background": "#1b1a1720",
    "scrollbarSlider.hoverBackground": "#1b1a1740",
  },
});

// Monaco measures character widths once. Measure again after the bundled
// IBM Plex Mono font has loaded, so the cursor lines up with the text.
document.fonts?.ready.then(() => monaco.editor.remeasureFonts());
