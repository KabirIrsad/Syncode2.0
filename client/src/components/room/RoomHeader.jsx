import { ArrowLeft, Check, Eye, Globe, Lock, MessageSquare, UserPlus, Users, WifiOff } from "lucide-react";
import { Link } from "react-router-dom";
import { formatTime } from "../../utils/format";
import Avatar from "../ui/Avatar";
import Button from "../ui/Button";
import Spinner from "../ui/Spinner";

const SaveStatus = ({ saveState, lastSavedAt, isConnected }) => {
  if (!isConnected) {
    return (
      <span className="inline-flex items-center gap-1 font-mono text-[12.5px] text-amber-700">
        <WifiOff className="h-3.5 w-3.5" /> Reconnecting...
      </span>
    );
  }
  if (saveState === "saving") {
    return (
      <span className="inline-flex items-center gap-1 font-mono text-[12.5px] text-neutral-500">
        <Spinner className="h-3.5 w-3.5" /> Saving...
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 font-mono text-[12.5px] text-neutral-500" title={lastSavedAt ? `Last saved at ${formatTime(lastSavedAt)}` : undefined}>
      <Check className="h-3.5 w-3.5 text-emerald-700" /> Saved
    </span>
  );
};

// Shows up to 4 online people, then "+N".
const PresenceStack = ({ onlineUsers }) => {
  const visible = onlineUsers.slice(0, 4);
  const extra = onlineUsers.length - visible.length;
  return (
    <div className="hidden items-center -space-x-1.5 sm:flex">
      {visible.map((user) => (
        <Avatar key={user.userId} name={user.username} src={user.profilePic} userId={user.userId} size="sm" className="ring-2 ring-neutral-50" title={`${user.username} (online)`} />
      ))}
      {extra > 0 && (
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-neutral-200 font-mono text-xs font-medium text-neutral-700 ring-2 ring-neutral-50">+{extra}</span>
      )}
    </div>
  );
};

const SidebarToggle = ({ isActive, onClick, icon: Icon, label, badge }) => (
  <button
    onClick={onClick}
    aria-pressed={isActive}
    title={label}
    className={`relative inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-[14.5px] font-medium transition-colors ${
      isActive ? "bg-neutral-900 text-neutral-50" : "text-neutral-600 hover:bg-neutral-200/60"
    }`}
  >
    <Icon className="h-[18px] w-[18px]" />
    <span className="hidden lg:inline">{label}</span>
    {badge > 0 && (
      <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent-500 px-1 font-mono text-[11.5px] font-semibold text-white">
        {badge > 99 ? "99+" : badge}
      </span>
    )}
  </button>
);

const RoomHeader = ({ room, myRole, saveState, lastSavedAt, isConnected, onlineUsers, sidebar, onToggleSidebar, unreadCount, onInvite }) => (
  <header className="flex h-16 shrink-0 items-center gap-3 border-b border-neutral-200 bg-neutral-50 px-3 sm:px-5">
    <Link to="/" className="rounded-md p-2 text-neutral-500 transition-colors hover:bg-neutral-200/60 hover:text-neutral-900" aria-label="Back to dashboard" title="Back to dashboard">
      <ArrowLeft className="h-5 w-5" />
    </Link>

    <div className="flex min-w-0 flex-1 items-center gap-3">
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          {room.visibility === "public" ? <Globe className="h-3.5 w-3.5 shrink-0 text-neutral-400" /> : <Lock className="h-3.5 w-3.5 shrink-0 text-neutral-400" />}
          <h1 className="truncate text-[18px] font-semibold text-neutral-900">{room.name}</h1>
        </div>
        <p className="hidden font-mono text-[12.5px] text-neutral-400 sm:block">{room.roomId}</p>
      </div>
      <SaveStatus saveState={saveState} lastSavedAt={lastSavedAt} isConnected={isConnected} />
      {myRole === "viewer" && (
        <span className="hidden items-center gap-1 rounded-[3px] border border-dashed border-amber-600 px-1.5 py-px font-mono text-[11.5px] font-medium uppercase tracking-wider text-amber-800 sm:inline-flex">
          <Eye className="h-3.5 w-3.5" /> View only
        </span>
      )}
    </div>

    <PresenceStack onlineUsers={onlineUsers} />

    <div className="flex items-center gap-1.5">
      <Button variant="secondary" size="sm" onClick={onInvite}>
        <UserPlus className="h-4 w-4" /> <span className="hidden sm:inline">Invite</span>
      </Button>
      <SidebarToggle isActive={sidebar === "people"} onClick={() => onToggleSidebar("people")} icon={Users} label="People" />
      <SidebarToggle isActive={sidebar === "chat"} onClick={() => onToggleSidebar("chat")} icon={MessageSquare} label="Chat" badge={unreadCount} />
    </div>
  </header>
);

export default RoomHeader;
