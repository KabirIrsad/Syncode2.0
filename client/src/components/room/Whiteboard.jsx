import { getAssetUrlsByImport } from "@tldraw/assets/imports.vite";
import { useEffect, useState } from "react";
import { Tldraw } from "tldraw";
import "tldraw/tldraw.css";

// Fonts and icons are bundled with the app instead of loaded from the tldraw CDN.
const assetUrls = getAssetUrlsByImport();

// Record types that make up the shared drawing. Per-user records (camera, pointer...) are ignored.
const SHARED_TYPES = new Set(["shape", "binding", "asset"]);

// Applies changes received from other users. mergeRemoteChanges marks them as "remote",
// so our own listener below does not send them back to the server.
const applyRemoteChanges = (store, changeList) => {
  store.mergeRemoteChanges(() => {
    for (const { changes } of changeList) {
      const { added = {}, updated = {}, removed = {} } = changes;
      const toPut = [...Object.values(added), ...Object.values(updated).map(([, to]) => to)];
      if (toPut.length) store.put(toPut);
      const toRemove = Object.keys(removed).filter((id) => store.has(id));
      if (toRemove.length) store.remove(toRemove);
    }
  });
};

// Collaborative tldraw whiteboard, synced with the original "canvas-change" socket event.
const Whiteboard = ({ socket, roomId, snapshot, canEdit, isActive }) => {
  const [editor, setEditor] = useState(null);

  // Load the saved whiteboard (on first load and again after a reconnect).
  useEffect(() => {
    if (!editor || !snapshot) return;
    const store = editor.store;
    const records = Object.values(snapshot.records || {});
    const serverIds = new Set(records.map((record) => record.id));
    store.mergeRemoteChanges(() => {
      const stale = store.allRecords().filter((record) => SHARED_TYPES.has(record.typeName) && !serverIds.has(record.id));
      if (stale.length) store.remove(stale.map((record) => record.id));
      if (records.length) store.put(records);
    });
  }, [editor, snapshot]);

  // Changes from other users.
  useEffect(() => {
    if (!editor || !socket) return undefined;
    const onCanvasChange = ({ newChanges }) => applyRemoteChanges(editor.store, newChanges);
    socket.on("canvas-change", onCanvasChange);
    return () => socket.off("canvas-change", onCanvasChange);
  }, [editor, socket]);

  // Our own changes: batch them for 100 ms and send them to the room.
  useEffect(() => {
    if (!editor || !socket) return undefined;
    let pending = [];
    let timer = null;

    const flush = () => {
      timer = null;
      if (pending.length === 0) return;
      socket.emit("canvas-change", { roomId, newChanges: pending });
      pending = [];
    };

    const stopListening = editor.store.listen(
      ({ changes }) => {
        pending.push({ changes });
        if (!timer) timer = setTimeout(flush, 100);
      },
      { source: "user", scope: "document" }
    );

    return () => {
      stopListening();
      clearTimeout(timer);
      flush();
    };
  }, [editor, socket, roomId]);

  // Keyboard shortcuts (like "r" for rectangle) only work while the whiteboard tab is open,
  // so typing in the code editor never changes the drawing.
  useEffect(() => {
    if (!editor) return;
    if (isActive) editor.focus();
    else editor.blur();
  }, [editor, isActive]);

  // Viewers can look and pan around, but not draw.
  useEffect(() => {
    editor?.updateInstanceState({ isReadonly: !canEdit });
  }, [editor, canEdit]);

  return (
    <div className="absolute inset-0">
      <Tldraw onMount={setEditor} autoFocus={false} assetUrls={assetUrls} />
    </div>
  );
};

export default Whiteboard;
