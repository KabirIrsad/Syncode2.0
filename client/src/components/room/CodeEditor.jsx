import Editor from "@monaco-editor/react";
import { useEffect, useRef, useState } from "react";
import "../../services/monaco";
import Spinner from "../ui/Spinner";
import { getLanguage } from "../../constants";
import { CURSOR_COLORS, getCursorColorIndex } from "../../utils/cursorColors";

const CURSOR_SEND_INTERVAL_MS = 60; // send at most ~16 cursor updates per second
const CURSOR_IDLE_MS = 4000; // hide the name label after 4 s without movement

// Creates the coloured caret + name label shown for one remote user.
// Monaco "content widgets" are DOM nodes that Monaco keeps at a line/column position.
const createCursorWidget = (monaco, cursor) => {
  const colorIndex = getCursorColorIndex(cursor.userId);
  const node = document.createElement("div");
  node.className = "remote-cursor";
  node.style.setProperty("--cursor-color", CURSOR_COLORS[colorIndex]);

  const label = document.createElement("div");
  label.className = "remote-cursor-label";
  label.textContent = cursor.username; // textContent, never innerHTML: names are user input
  node.appendChild(label);

  const widget = {
    position: cursor.position,
    getId: () => `remote-cursor-${cursor.socketId}`,
    getDomNode: () => node,
    getPosition: () => ({
      position: widget.position,
      preference: [monaco.editor.ContentWidgetPositionPreference.EXACT],
    }),
  };
  return { widget, node, colorIndex, idleTimer: null, decorations: null };
};

// Monaco editor (the same editor used by VS Code). The code is "controlled":
// it always shows `code`, and every local edit is reported through onChange.
// It also shows where other people's cursors are (remoteCursors) and reports
// our own cursor through onCursorChange.
const CodeEditor = ({ code, language, canEdit, onChange, remoteCursors = {}, onCursorChange, onRun }) => {
  const editorRef = useRef(null);
  const monacoRef = useRef(null);
  const cursorViewsRef = useRef(new Map()); // socketId -> { widget, node, decorations, ... }
  const onCursorChangeRef = useRef(onCursorChange);
  onCursorChangeRef.current = onCursorChange;
  const onRunRef = useRef(onRun);
  onRunRef.current = onRun;
  const [isMounted, setIsMounted] = useState(false);

  const handleMount = (editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;
    setIsMounted(true); // draws cursors that arrived while Monaco was still loading

    // Ctrl+Enter (Cmd+Enter on Mac) runs the code.
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => onRunRef.current?.());

    // Report our own cursor, throttled. Only while the user is in the editor, so
    // cursor jumps caused by code arriving from other people are not sent back.
    let lastSentAt = 0;
    let pendingTimer = null;
    const sendCursor = () => {
      pendingTimer = null;
      lastSentAt = Date.now();
      const selection = editor.getSelection();
      if (!selection) return;
      onCursorChangeRef.current?.({
        position: { lineNumber: selection.positionLineNumber, column: selection.positionColumn },
        selection: selection.isEmpty()
          ? null
          : {
              startLineNumber: selection.startLineNumber,
              startColumn: selection.startColumn,
              endLineNumber: selection.endLineNumber,
              endColumn: selection.endColumn,
            },
      });
    };
    editor.onDidChangeCursorSelection(() => {
      if (!editor.hasTextFocus() || pendingTimer) return;
      const wait = Math.max(0, CURSOR_SEND_INTERVAL_MS - (Date.now() - lastSentAt));
      pendingTimer = setTimeout(sendCursor, wait);
    });
  };

  // Draw / move / remove the remote cursors whenever they change (or the code changes,
  // because a position may need to be clamped to the new text).
  useEffect(() => {
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    const model = editor?.getModel();
    if (!editor || !monaco || !model) return;
    const views = cursorViewsRef.current;

    // Remove cursors of people who left.
    for (const [socketId, view] of views) {
      if (!remoteCursors[socketId]) {
        clearTimeout(view.idleTimer);
        editor.removeContentWidget(view.widget);
        view.decorations?.clear();
        views.delete(socketId);
      }
    }

    for (const cursor of Object.values(remoteCursors)) {
      let view = views.get(cursor.socketId);
      const isNew = !view;
      if (isNew) {
        view = createCursorWidget(monaco, cursor);
        view.decorations = editor.createDecorationsCollection([]);
        views.set(cursor.socketId, view);
      }

      const position = model.validatePosition(cursor.position);
      view.widget.position = position;
      view.node.classList.toggle("remote-cursor--first-line", position.lineNumber === 1);

      // Selection highlight in the user's colour.
      const selection = cursor.selection && model.validateRange(cursor.selection);
      view.decorations.set(
        selection && !selection.isEmpty()
          ? [{ range: selection, options: { className: `remote-selection-${view.colorIndex}` } }]
          : []
      );

      if (isNew) editor.addContentWidget(view.widget);
      else editor.layoutContentWidget(view.widget);

      // Show the name again after a move, then fade it out when the cursor stays still.
      if (view.lastUpdatedAt !== cursor.updatedAt) {
        view.lastUpdatedAt = cursor.updatedAt;
        view.node.classList.remove("remote-cursor--idle");
        clearTimeout(view.idleTimer);
        view.idleTimer = setTimeout(() => view.node.classList.add("remote-cursor--idle"), CURSOR_IDLE_MS);
      }
    }
  }, [remoteCursors, code, isMounted]);

  // Clean up timers when the editor goes away.
  useEffect(() => {
    const views = cursorViewsRef.current;
    return () => views.forEach((view) => clearTimeout(view.idleTimer));
  }, []);

  return (
    <Editor
      height="100%"
      theme="syncode-paper"
      language={getLanguage(language).monaco}
      value={code}
      onChange={(value) => onChange(value ?? "")}
      onMount={handleMount}
      loading={<Spinner className="h-5 w-5 text-neutral-400" />}
      options={{
        readOnly: !canEdit,
        readOnlyMessage: { value: "You have view-only access to this room." },
        minimap: { enabled: false },
        fontFamily: '"IBM Plex Mono", ui-monospace, Menlo, Consolas, monospace',
        fontSize: 15,
        lineHeight: 24,
        scrollBeyondLastLine: false,
        automaticLayout: true,
        padding: { top: 12, bottom: 12 },
        renderLineHighlight: "line",
        tabSize: 4,
        cursorBlinking: "smooth",
        lineNumbersMinChars: 3,
      }}
    />
  );
};

export default CodeEditor;
