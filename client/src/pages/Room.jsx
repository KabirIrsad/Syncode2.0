import { Code2, History, PenTool, Play, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import ChatPanel from "../components/room/ChatPanel";
import CodeEditor from "../components/room/CodeEditor";
import HistoryModal from "../components/room/HistoryModal";
import InviteModal from "../components/room/InviteModal";
import IOPanel from "../components/room/IOPanel";
import ParticipantsPanel from "../components/room/ParticipantsPanel";
import RoomHeader from "../components/room/RoomHeader";
import Whiteboard from "../components/room/Whiteboard";
import Button from "../components/ui/Button";
import ConfirmDialog from "../components/ui/ConfirmDialog";
import { FullPageSpinner } from "../components/ui/Spinner";
import { CODE_SNIPPETS, DEFAULT_ROOM_CODE, LANGUAGES } from "../constants";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import useRunCode from "../hooks/useRunCode";
import { collabApi, getErrorMessage } from "../services/api";
import { initSocket } from "../services/socket";

// When switching language, replace the code with a starter snippet only if nothing was written yet.
const isStarterCode = (code) => !code.trim() || code === DEFAULT_ROOM_CODE || Object.values(CODE_SNIPPETS).includes(code);

// Keyboard shortcut for Run, as shown on the button.
const RUN_SHORTCUT = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘ ⏎" : "Ctrl ⏎";

const TabButton = ({ isActive, onClick, icon: Icon, children }) => (
  <button
    onClick={onClick}
    aria-label={children}
    className={`inline-flex h-12 items-center gap-1.5 border-b-2 px-0.5 text-[14.5px] font-medium transition-colors ${
      isActive ? "border-accent-500 text-neutral-900" : "border-transparent text-neutral-500 hover:text-neutral-800"
    }`}
  >
    <Icon className="h-4 w-4" /> <span className="hidden min-[420px]:inline">{children}</span>
  </button>
);

const Room = () => {
  const { roomId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { user, refreshUser } = useAuth();

  // Room and connection
  const [room, setRoom] = useState(null);
  const [myRole, setMyRole] = useState(null);
  const [pageError, setPageError] = useState("");
  const [socket, setSocket] = useState(null);
  const [isConnected, setIsConnected] = useState(false);
  const [isSynced, setIsSynced] = useState(false);
  const [clients, setClients] = useState([]);
  // Live cursors of other people: socketId -> { userId, username, position, selection, updatedAt }
  const [remoteCursors, setRemoteCursors] = useState({});
  const lastCursorRef = useRef(null); // our own last cursor, re-sent when someone joins

  // Code
  const [code, setCode] = useState("");
  const [language, setLanguage] = useState("javascript");
  const [saveState, setSaveState] = useState("saved");
  const [lastSavedAt, setLastSavedAt] = useState(null);
  const [stdin, setStdin] = useState("");
  const { isRunning, result, runCode, clearResult } = useRunCode();

  // Whiteboard, chat and layout
  const [whiteboardSnapshot, setWhiteboardSnapshot] = useState(null);
  const [messages, setMessages] = useState([]);
  const [hasMoreMessages, setHasMoreMessages] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [activeTab, setActiveTab] = useState("code");
  const [sidebar, setSidebar] = useState(() => (window.innerWidth >= 1024 ? "chat" : null));
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);
  const [memberToRemove, setMemberToRemove] = useState(null);

  // Socket handlers are registered once, so they read changing values through refs.
  const sidebarRef = useRef(sidebar);
  const roomRef = useRef(room);
  sidebarRef.current = sidebar;
  roomRef.current = room;

  const canEdit = myRole === "owner" || myRole === "editor";

  const reloadRoom = useCallback(async () => {
    try {
      const { data } = await collabApi.get(`/rooms/${roomId}`);
      setRoom(data.room);
      setMyRole(data.room.myRole);
    } catch {
      // Not critical: the member list just stays as it was.
    }
  }, [roomId]);

  // ---------- 1. join the room over REST, 2. load chat, 3. connect the socket ----------
  useEffect(() => {
    let isCancelled = false;
    let activeSocket = null;
    const inviteCode = searchParams.get("code") || undefined;

    const leaveWithMessage = (message) => {
      toast.error(message);
      navigate("/", { replace: true });
    };

    const setup = async () => {
      try {
        const { data } = await collabApi.post(`/rooms/${roomId}/join`, { inviteCode });
        if (isCancelled) return;
        setRoom(data.room);
        setMyRole(data.room.myRole);
        if (!data.alreadyMember) toast.success(`You joined "${data.room.name}"`);
        // Remove the invite code from the address bar once it has been used.
        if (inviteCode) navigate(`/room/${roomId}`, { replace: true });
      } catch (error) {
        if (!isCancelled) setPageError(getErrorMessage(error, "Could not open this room."));
        return;
      }

      collabApi
        .get(`/rooms/${roomId}/messages`)
        .then(({ data }) => {
          if (isCancelled) return;
          setMessages(data.messages);
          setHasMoreMessages(data.hasMore);
        })
        .catch(() => toast.error("Could not load chat messages"));

      const newSocket = initSocket();
      activeSocket = newSocket;

      // "connect" also fires after every reconnect, so we (re)join the room each time.
      newSocket.on("connect", () => {
        setIsConnected(true);
        newSocket.emit("join", { roomId }, (response) => {
          if (!response?.ok) leaveWithMessage(response?.error || "Could not join the room");
        });
      });
      newSocket.on("disconnect", () => setIsConnected(false));
      newSocket.on("connect_error", (error) => {
        setIsConnected(false);
        if (/authenticated|expired/i.test(error.message)) {
          newSocket.disconnect();
          toast.error("Your session has expired. Please sign in again.");
          refreshUser();
        }
      });

      newSocket.on("sync-changes", ({ roomData, role }) => {
        setCode(roomData.code);
        setLanguage(roomData.language);
        setWhiteboardSnapshot({ records: roomData.whiteboard, receivedAt: Date.now() });
        setLastSavedAt(roomData.lastSavedAt);
        setSaveState("saved");
        setMyRole(role);
        setIsSynced(true);
      });

      newSocket.on("joined", ({ clients: roomClients, username, userId, isNewUserInRoom }) => {
        setClients(roomClients);
        // Let the newcomer see where our cursor already is.
        if (userId !== user._id && lastCursorRef.current) {
          newSocket.emit("cursor-move", { roomId, ...lastCursorRef.current });
        }
        if (userId !== user._id && isNewUserInRoom) toast.info(`${username} joined the room`);
        if (!roomRef.current?.members.some((member) => member.userId === userId)) reloadRoom();
      });
      newSocket.on("disconnected", ({ socketId, username, userLeft }) => {
        setClients((current) => current.filter((client) => client.socketId !== socketId));
        if (userLeft) toast.info(`${username} left the room`);
      });
      newSocket.on("presence", ({ clients: roomClients }) => setClients(roomClients));

      newSocket.on("cursor-move", (cursor) => {
        if (cursor.userId === user._id) return; // our own cursor in another tab
        setRemoteCursors((current) => ({ ...current, [cursor.socketId]: { ...cursor, updatedAt: Date.now() } }));
      });

      newSocket.on("code-change", ({ code: newCode }) => {
        setCode(newCode);
        setSaveState("saving");
      });
      newSocket.on("language-change", ({ language: newLanguage }) => setLanguage(newLanguage));
      newSocket.on("code-saved", ({ savedAt }) => {
        setSaveState("saved");
        setLastSavedAt(savedAt);
      });
      newSocket.on("code-restored", ({ username }) => toast.info(`${username} restored an earlier version`));
      newSocket.on("history-updated", () => setHistoryRefreshKey((key) => key + 1));

      newSocket.on("message", (message) => {
        setMessages((current) => [...current, message]);
        if (message.senderId !== user._id && sidebarRef.current !== "chat") {
          setUnreadCount((count) => count + 1);
        }
      });
      newSocket.on("message-deleted", ({ messageId }) => {
        setMessages((current) => current.filter((message) => message.id !== messageId));
      });

      newSocket.on("role-updated", ({ role }) => {
        setMyRole(role);
        toast.info(`Your role is now ${role}`);
        reloadRoom();
      });
      newSocket.on("removed-from-room", ({ message }) => leaveWithMessage(message));
      newSocket.on("room-deleted", ({ message }) => leaveWithMessage(message));
      newSocket.on("room-error", ({ message }) => toast.error(message));

      setSocket(newSocket);
    };

    setup();

    return () => {
      isCancelled = true;
      activeSocket?.removeAllListeners();
      activeSocket?.disconnect();
    };
    // Run once per room. Other values are read through refs or are stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId]);

  // Forget the cursors of people who are no longer connected.
  useEffect(() => {
    const connectedSocketIds = new Set(clients.map((client) => client.socketId));
    setRemoteCursors((current) => {
      const stillConnected = Object.entries(current).filter(([socketId]) => connectedSocketIds.has(socketId));
      return stillConnected.length === Object.keys(current).length ? current : Object.fromEntries(stillConnected);
    });
  }, [clients]);

  // Opening the chat marks messages as read.
  useEffect(() => {
    if (sidebar === "chat") setUnreadCount(0);
  }, [sidebar]);

  // ---------- user actions ----------

  const handleCodeChange = (newCode) => {
    setCode(newCode);
    setSaveState("saving");
    socket?.emit("code-change", { roomId, code: newCode });
  };

  const handleCursorChange = (cursor) => {
    lastCursorRef.current = cursor;
    socket?.emit("cursor-move", { roomId, ...cursor });
  };

  const handleLanguageChange = (newLanguage) => {
    setLanguage(newLanguage);
    socket?.emit("language-change", { roomId, language: newLanguage });
    if (isStarterCode(code)) handleCodeChange(CODE_SNIPPETS[newLanguage] || "");
  };

  const handleRun = () => {
    if (isRunning) return;
    if (!code.trim()) {
      toast.error("Write some code first");
      return;
    }
    runCode({ language, code, stdin });
  };

  // Ctrl+Enter / Cmd+Enter runs the code from anywhere in the room (the editor handles it itself).
  const handleRunRef = useRef(handleRun);
  handleRunRef.current = handleRun;
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey)) return;
      if (event.target.closest?.(".monaco-editor")) return;
      event.preventDefault();
      handleRunRef.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Show the room name in the browser tab.
  useEffect(() => {
    if (!room?.name) return undefined;
    document.title = `${room.name} · Syncode`;
    return () => {
      document.title = "Syncode";
    };
  }, [room?.name]);

  const sendMessage = (content) => socket?.emit("message", { roomId, message: content });
  const deleteMessage = (messageId) => socket?.emit("delete-message", { roomId, messageId });

  const loadOlderMessages = async () => {
    if (messages.length === 0) return;
    try {
      const { data } = await collabApi.get(`/rooms/${roomId}/messages`, { params: { before: messages[0].createdAt } });
      setMessages((current) => [...data.messages, ...current]);
      setHasMoreMessages(data.hasMore);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const changeMemberRole = async (member, role) => {
    try {
      const { data } = await collabApi.patch(`/rooms/${roomId}/members/${member.userId}`, { role });
      setRoom(data.room);
      toast.success(`${member.username} is now ${role === "viewer" ? "a viewer" : "an editor"}`);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const confirmRemoveMember = async () => {
    try {
      await collabApi.delete(`/rooms/${roomId}/members/${memberToRemove.userId}`);
      toast.success(`${memberToRemove.username} was removed`);
      setMemberToRemove(null);
      reloadRoom();
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const toggleSidebar = (panel) => setSidebar((current) => (current === panel ? null : panel));

  // One entry per online user (a user may have several tabs open).
  const onlineUsers = useMemo(() => {
    const byUser = new Map();
    clients.forEach((client) => byUser.set(client.userId, client));
    return [...byUser.values()];
  }, [clients]);
  const onlineUserIds = useMemo(() => new Set(onlineUsers.map((client) => client.userId)), [onlineUsers]);

  // ---------- render ----------

  if (pageError) {
    return (
      <div className="flex min-h-full flex-col items-center justify-center px-4 text-center">
        <h1 className="font-display text-4xl text-neutral-900">Can&apos;t open this room</h1>
        <p className="mt-2 max-w-sm text-sm text-neutral-500">{pageError}</p>
        <Link to="/" className="mt-6 inline-flex h-10 items-center rounded-md bg-neutral-900 px-4 text-sm font-medium text-neutral-50 hover:bg-neutral-700">
          Back to dashboard
        </Link>
      </div>
    );
  }

  if (!room || !isSynced) return <FullPageSpinner label="Joining room..." />;

  return (
    <div className="flex h-screen flex-col bg-neutral-50">
      <RoomHeader
        room={room}
        myRole={myRole}
        saveState={saveState}
        lastSavedAt={lastSavedAt}
        isConnected={isConnected}
        onlineUsers={onlineUsers}
        sidebar={sidebar}
        onToggleSidebar={toggleSidebar}
        unreadCount={unreadCount}
        onInvite={() => setIsInviteOpen(true)}
      />

      <div className="relative flex min-h-0 flex-1">
        <main className="flex min-w-0 flex-1 flex-col">
          {/* Tabs + editor toolbar */}
          <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-neutral-200 px-3 sm:gap-3 sm:px-4">
            <div className="flex shrink-0 items-center gap-4 self-end sm:gap-5">
              <TabButton isActive={activeTab === "code"} onClick={() => setActiveTab("code")} icon={Code2}>
                Code
              </TabButton>
              <TabButton isActive={activeTab === "whiteboard"} onClick={() => setActiveTab("whiteboard")} icon={PenTool}>
                Whiteboard
              </TabButton>
            </div>

            {activeTab === "code" && (
              <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
                <select
                  value={language}
                  onChange={(event) => handleLanguageChange(event.target.value)}
                  disabled={!canEdit}
                  aria-label="Language"
                  className="h-9 min-w-0 max-w-[9.5rem] cursor-pointer rounded-md border border-neutral-300 bg-white px-2 font-mono text-[13.5px] text-neutral-800 hover:border-neutral-500 focus:border-neutral-900 focus:outline-none disabled:cursor-not-allowed disabled:bg-neutral-100 sm:max-w-none"
                >
                  {LANGUAGES.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
                <Button variant="ghost" size="sm" onClick={() => setIsHistoryOpen(true)} title="Version history">
                  <History className="h-4 w-4" /> <span className="hidden md:inline">History</span>
                </Button>
                <Button variant="accent" size="sm" onClick={handleRun} isLoading={isRunning} title={`Run (${RUN_SHORTCUT.replace("⏎", "Enter")})`} aria-label="Run" aria-keyshortcuts="Control+Enter Meta+Enter">
                  {!isRunning && <Play className="h-3.5 w-3.5" />} Run
                  <kbd className="ml-1 hidden rounded border border-white/40 px-1 font-mono text-[11.5px] font-normal leading-4 text-white/90 lg:inline">{RUN_SHORTCUT}</kbd>
                </Button>
              </div>
            )}
          </div>

          {/* Both views stay mounted so the whiteboard keeps receiving live changes. */}
          <div className="relative min-h-0 flex-1">
            <div className={`absolute inset-0 flex flex-col ${activeTab === "code" ? "" : "invisible"}`}>
              <div className="min-h-0 flex-1">
                <CodeEditor
                  code={code}
                  language={language}
                  canEdit={canEdit}
                  onChange={handleCodeChange}
                  remoteCursors={remoteCursors}
                  onCursorChange={handleCursorChange}
                  onRun={handleRun}
                />
              </div>
              <div className="h-52 shrink-0 border-t border-neutral-200 sm:h-56">
                <IOPanel stdin={stdin} onStdinChange={setStdin} isRunning={isRunning} result={result} onClear={clearResult} runShortcut={RUN_SHORTCUT} />
              </div>
            </div>
            <div className={`absolute inset-0 ${activeTab === "whiteboard" ? "" : "pointer-events-none invisible"}`}>
              <Whiteboard socket={socket} roomId={roomId} snapshot={whiteboardSnapshot} canEdit={canEdit} isActive={activeTab === "whiteboard"} />
            </div>
          </div>
        </main>

        {sidebar && (
          <aside className="absolute inset-y-0 right-0 z-30 flex w-full max-w-sm flex-col border-l border-neutral-200 bg-neutral-50 shadow-block sm:w-80 lg:static lg:shadow-none">
            <div className="flex h-12 shrink-0 items-center justify-between border-b border-neutral-200 px-4">
              <h2 className="eyebrow text-neutral-700">{sidebar === "chat" ? "Chat" : "People"}</h2>
              <button onClick={() => setSidebar(null)} className="rounded p-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-600" aria-label="Close panel">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1">
              {sidebar === "chat" ? (
                <ChatPanel
                  messages={messages}
                  currentUserId={user._id}
                  isOwner={myRole === "owner"}
                  hasMore={hasMoreMessages}
                  onLoadMore={loadOlderMessages}
                  onSend={sendMessage}
                  onDelete={deleteMessage}
                />
              ) : (
                <ParticipantsPanel
                  members={room.members}
                  onlineUserIds={onlineUserIds}
                  currentUserId={user._id}
                  isOwner={myRole === "owner"}
                  onChangeRole={changeMemberRole}
                  onRemove={setMemberToRemove}
                />
              )}
            </div>
          </aside>
        )}
      </div>

      <InviteModal isOpen={isInviteOpen} onClose={() => setIsInviteOpen(false)} room={room} myRole={myRole} onRoomUpdated={setRoom} />
      <HistoryModal isOpen={isHistoryOpen} onClose={() => setIsHistoryOpen(false)} roomId={roomId} canEdit={canEdit} refreshKey={historyRefreshKey} />
      <ConfirmDialog
        isOpen={Boolean(memberToRemove)}
        onClose={() => setMemberToRemove(null)}
        onConfirm={confirmRemoveMember}
        title="Remove participant?"
        confirmLabel="Remove"
        message={`${memberToRemove?.username} will lose access to this room until invited again.`}
      />
    </div>
  );
};

export default Room;
