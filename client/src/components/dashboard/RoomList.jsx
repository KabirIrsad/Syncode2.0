import { ArrowUpRight, Globe, Link2, Lock, LogOut, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { getLanguage } from "../../constants";
import { CURSOR_COLORS, getCursorColorIndex } from "../../utils/cursorColors";
import { formatDate, timeAgo } from "../../utils/format";
import Avatar from "../ui/Avatar";
import RoleBadge from "../ui/RoleBadge";

// Two letters from the room name, e.g. "Team project" -> "TP".
const roomInitials = (name = "") => {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "#";
  return (words[0][0] + (words[1]?.[0] || words[0][1] || "")).toUpperCase();
};

const iconButton =
  "inline-flex h-9 w-9 items-center justify-center rounded-md text-neutral-500 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-400";

// Up to 4 member pictures, then "+N".
const MemberStack = ({ members = [], total }) => {
  const visible = members.slice(0, 4);
  const extra = total - visible.length;
  return (
    <div className="flex items-center -space-x-2">
      {visible.map((member) => (
        <Avatar key={member.userId} name={member.username} src={member.profilePic} userId={member.userId} size="xs" className="ring-2 ring-white" />
      ))}
      {extra > 0 && (
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-neutral-100 font-mono text-[11.5px] font-medium text-neutral-600 ring-2 ring-white">
          +{extra}
        </span>
      )}
    </div>
  );
};

const RoomCard = ({ room, onCopyInvite, onDelete, onLeave }) => {
  const canInvite = room.myRole === "owner" || room.myRole === "editor";
  const color = CURSOR_COLORS[getCursorColorIndex(room.roomId)];
  const language = room.language ? getLanguage(room.language).label : null;

  return (
    <li className="group relative flex flex-col rounded-xl border border-neutral-200 bg-white p-5 transition-all duration-150 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:border-neutral-900 hover:shadow-block">
      <div className="flex items-start gap-4">
        <span
          aria-hidden="true"
          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg font-mono text-lg font-semibold"
          style={{ backgroundColor: `${color}1a`, color }}
        >
          {roomInitials(room.name)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2.5">
            {/* The link covers the whole card, so anywhere on it opens the room. */}
            <Link
              to={`/room/${room.roomId}`}
              className="truncate text-[18px] font-semibold text-neutral-900 after:absolute after:inset-0 after:rounded-xl after:content-[''] focus:outline-none focus-visible:after:ring-2 focus-visible:after:ring-accent-400"
            >
              {room.name}
            </Link>
            <RoleBadge role={room.myRole} />
          </div>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[12.5px] text-neutral-500">
            <span className="inline-flex items-center gap-1">
              {room.visibility === "public" ? <Globe className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
              {room.visibility === "public" ? "public" : "private"}
            </span>
            <span className="text-neutral-300">·</span>
            <span>{room.roomId}</span>
          </p>
        </div>
        {language && (
          <span className="hidden shrink-0 rounded-full border border-neutral-200 bg-neutral-50 px-2.5 py-0.5 font-mono text-[12.5px] text-neutral-600 sm:inline">
            {language}
          </span>
        )}
      </div>

      <div className="mt-5 flex items-center justify-between gap-3 border-t border-neutral-100 pt-4">
        <div className="flex min-w-0 items-center gap-3">
          <MemberStack members={room.members} total={room.memberCount} />
          <span className="truncate text-[14.5px] text-neutral-500" title={`Created ${formatDate(room.createdAt)}`}>
            {room.memberCount} {room.memberCount === 1 ? "member" : "members"} · active {timeAgo(room.updatedAt)}
          </span>
        </div>

        {/* Buttons sit above the card link. */}
        <div className="relative z-10 flex shrink-0 items-center gap-0.5">
          {canInvite && (
            <button onClick={() => onCopyInvite(room)} className={`${iconButton} hover:bg-neutral-100 hover:text-neutral-900`} title="Copy invite link" aria-label={`Copy invite link for ${room.name}`}>
              <Link2 className="h-[18px] w-[18px]" />
            </button>
          )}
          {room.myRole === "owner" ? (
            <button onClick={() => onDelete(room)} className={`${iconButton} hover:bg-red-50 hover:text-red-700`} title="Delete room" aria-label={`Delete ${room.name}`}>
              <Trash2 className="h-[18px] w-[18px]" />
            </button>
          ) : (
            <button onClick={() => onLeave(room)} className={`${iconButton} hover:bg-neutral-100 hover:text-neutral-900`} title="Leave room" aria-label={`Leave ${room.name}`}>
              <LogOut className="h-[18px] w-[18px]" />
            </button>
          )}
          <Link
            to={`/room/${room.roomId}`}
            tabIndex={-1}
            aria-hidden="true"
            className="ml-1 inline-flex h-9 items-center gap-1 rounded-md bg-neutral-900 px-3.5 text-[14.5px] font-medium text-neutral-50 transition-colors hover:bg-accent-600"
          >
            Open <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </li>
  );
};

const RoomList = ({ rooms, ...handlers }) => (
  <ul className="grid gap-5 md:grid-cols-2">
    {rooms.map((room) => (
      <RoomCard key={room.roomId} room={room} {...handlers} />
    ))}
  </ul>
);

export default RoomList;
