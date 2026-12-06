import { ArrowRight, LogIn, Plus, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import AppHeader from "../components/AppHeader";
import CreateRoomModal from "../components/dashboard/CreateRoomModal";
import RoomList from "../components/dashboard/RoomList";
import Button from "../components/ui/Button";
import ConfirmDialog from "../components/ui/ConfirmDialog";
import Spinner from "../components/ui/Spinner";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { collabApi, getErrorMessage } from "../services/api";
import { copyToClipboard } from "../utils/clipboard";

const ROOM_ID_PATTERN = /[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}/i;

// Accepts a plain room ID or a full invite link and returns the room page path.
const parseJoinInput = (input) => {
  const value = input.trim();
  const roomId = value.match(ROOM_ID_PATTERN)?.[0]?.toLowerCase();
  if (!roomId) return null;
  try {
    const code = new URL(value).searchParams.get("code");
    return code ? `/room/${roomId}?code=${encodeURIComponent(code)}` : `/room/${roomId}`;
  } catch {
    return `/room/${roomId}`;
  }
};

const Dashboard = () => {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [rooms, setRooms] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [joinInput, setJoinInput] = useState("");
  const [joinError, setJoinError] = useState("");
  const [pendingAction, setPendingAction] = useState(null); // { type: "delete" | "leave", room }
  const [isActionLoading, setIsActionLoading] = useState(false);

  const loadRooms = useCallback(async () => {
    setIsLoading(true);
    setLoadError("");
    try {
      const { data } = await collabApi.get("/rooms");
      setRooms(data.rooms);
    } catch (error) {
      setLoadError(getErrorMessage(error, "Could not load your rooms."));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRooms();
  }, [loadRooms]);

  const handleJoin = (event) => {
    event.preventDefault();
    const path = parseJoinInput(joinInput);
    if (!path) {
      setJoinError("Enter a room ID like abcd-efgh-jkmn or paste an invite link");
      return;
    }
    navigate(path);
  };

  const copyInvite = async (room) => {
    try {
      const { data } = await collabApi.post(`/rooms/${room.roomId}/invite`);
      const link = `${window.location.origin}/join/${room.roomId}?code=${data.inviteCode}`;
      const copied = await copyToClipboard(link);
      copied ? toast.success("Invite link copied") : toast.error("Could not copy the link");
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const confirmAction = async () => {
    const { type, room } = pendingAction;
    setIsActionLoading(true);
    try {
      if (type === "delete") await collabApi.delete(`/rooms/${room.roomId}`);
      else await collabApi.delete(`/rooms/${room.roomId}/members/me`);
      setRooms((current) => current.filter((item) => item.roomId !== room.roomId));
      toast.success(type === "delete" ? "Room deleted" : "You left the room");
      setPendingAction(null);
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setIsActionLoading(false);
    }
  };

  const firstName = user.username.split(" ")[0];
  const todayLabel = new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });

  return (
    <div className="min-h-full">
      <AppHeader />

      <main className="mx-auto max-w-5xl px-4 pb-20 pt-10 sm:px-6 sm:pt-14">
        <p className="eyebrow">{todayLabel}</p>
        <h1 className="mt-3 font-display text-[48px] leading-none text-neutral-900 sm:text-[64px]">
          Welcome back, <em className="text-accent-600">{firstName}</em>.
        </h1>

        {/* Start or join */}
        <section className="mt-10 grid gap-5 md:grid-cols-[5fr_7fr]">
          <div className="relative overflow-hidden rounded-xl bg-neutral-900 p-6 text-neutral-50 sm:p-7">
            <div className="paper-grid pointer-events-none absolute inset-0 opacity-[0.35] invert" aria-hidden="true" />
            <div className="relative">
              <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-accent-500 text-white">
                <Plus className="h-6 w-6" />
              </span>
              <h2 className="mt-4 font-display text-[30px] leading-none">Start a new room</h2>
              <p className="mt-2 text-sm text-neutral-300">A shared editor, whiteboard and chat. Invite people with one link.</p>
              <button
                onClick={() => setIsCreateOpen(true)}
                className="mt-6 inline-flex h-11 items-center gap-2 rounded-md bg-neutral-50 px-5 text-sm font-medium text-neutral-900 transition-colors hover:bg-accent-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-400 focus-visible:ring-offset-2 focus-visible:ring-offset-neutral-900"
              >
                <Plus className="h-[18px] w-[18px]" /> New room
              </button>
            </div>
          </div>

          <form onSubmit={handleJoin} className="flex flex-col justify-between rounded-xl border border-neutral-200 bg-white p-6 sm:p-7">
            <div>
              <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-neutral-100 text-neutral-700">
                <LogIn className="h-[22px] w-[22px]" />
              </span>
              <h2 className="mt-4 font-display text-[30px] leading-none text-neutral-900">
                <label htmlFor="join-room">Join a room</label>
              </h2>
              <p className="mt-2 text-sm text-neutral-500">Paste a room ID like <span className="font-mono text-neutral-700">abcd-efgh-jkmn</span> or an invite link.</p>
            </div>
            <div className="mt-6">
              <div className="flex gap-2">
                <input
                  id="join-room"
                  value={joinInput}
                  onChange={(event) => {
                    setJoinInput(event.target.value);
                    setJoinError("");
                  }}
                  placeholder="Room ID or invite link"
                  className="h-11 min-w-0 flex-1 rounded-md border border-neutral-300 bg-neutral-50 px-3.5 font-mono text-[14.5px] placeholder:font-sans placeholder:text-sm placeholder:text-neutral-400 focus:border-neutral-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-accent-100"
                />
                <Button type="submit" variant="secondary">
                  Join <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
              {joinError && <p className="mt-1.5 text-[14.5px] text-red-700">{joinError}</p>}
            </div>
          </form>
        </section>

        {/* Rooms */}
        <section className="mt-14">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="eyebrow">
              Your rooms {!isLoading && rooms.length > 0 && <span className="text-neutral-400">/ {rooms.length}</span>}
            </h2>
            {!isLoading && rooms.length > 0 && (
              <Button variant="ghost" size="sm" onClick={loadRooms}>
                <RefreshCw className="h-3.5 w-3.5" /> Refresh
              </Button>
            )}
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center rounded-xl border border-neutral-200 bg-white py-20 text-neutral-400">
              <Spinner />
            </div>
          ) : loadError ? (
            <div className="rounded-xl border border-neutral-200 bg-white py-12 text-center">
              <p className="text-sm text-red-700">{loadError}</p>
              <Button variant="secondary" size="sm" className="mt-3" onClick={loadRooms}>
                Try again
              </Button>
            </div>
          ) : rooms.length === 0 ? (
            <div className="paper-grid flex flex-col items-start rounded-xl border border-dashed border-neutral-300 px-8 py-14 sm:px-10">
              <p className="font-display text-[40px] italic leading-none text-neutral-900">No rooms yet</p>
              <p className="mt-3 max-w-md text-[16.5px] leading-relaxed text-neutral-600">
                A room is a shared editor, whiteboard and chat. Create one, then send the invite link to a friend.
              </p>
              <Button className="mt-6" onClick={() => setIsCreateOpen(true)}>
                <Plus className="h-4 w-4" /> Create your first room
              </Button>
            </div>
          ) : (
            <RoomList
              rooms={rooms}
              onCopyInvite={copyInvite}
              onDelete={(room) => setPendingAction({ type: "delete", room })}
              onLeave={(room) => setPendingAction({ type: "leave", room })}
            />
          )}
        </section>
      </main>

      <CreateRoomModal isOpen={isCreateOpen} onClose={() => setIsCreateOpen(false)} onCreated={(room) => navigate(`/room/${room.roomId}`)} />

      <ConfirmDialog
        isOpen={Boolean(pendingAction)}
        onClose={() => setPendingAction(null)}
        onConfirm={confirmAction}
        isLoading={isActionLoading}
        title={pendingAction?.type === "delete" ? "Delete room?" : "Leave room?"}
        confirmLabel={pendingAction?.type === "delete" ? "Delete" : "Leave"}
        message={
          pendingAction?.type === "delete"
            ? `"${pendingAction?.room.name}" and all of its code, messages, history and whiteboard will be permanently deleted.`
            : `You will lose access to "${pendingAction?.room.name}" until you are invited again.`
        }
      />
    </div>
  );
};

export default Dashboard;
