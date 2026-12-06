import { UserMinus } from "lucide-react";
import Avatar from "../ui/Avatar";
import RoleBadge from "../ui/RoleBadge";

// Lists room members, with a green dot for people who are online right now.
// The owner can change roles and remove people.
const ParticipantsPanel = ({ members, onlineUserIds, currentUserId, isOwner, onChangeRole, onRemove }) => {
  const sortedMembers = [...members].sort((a, b) => {
    const onlineDiff = Number(onlineUserIds.has(b.userId)) - Number(onlineUserIds.has(a.userId));
    if (onlineDiff !== 0) return onlineDiff;
    if (a.role === "owner") return -1;
    if (b.role === "owner") return 1;
    return a.username.localeCompare(b.username);
  });

  const onlineCount = members.filter((member) => onlineUserIds.has(member.userId)).length;

  return (
    <div className="h-full overflow-y-auto px-2 py-3">
      <p className="eyebrow px-2 pb-3">
        {onlineCount} online · {members.length} member{members.length === 1 ? "" : "s"}
      </p>
      <ul className="space-y-0.5">
        {sortedMembers.map((member) => {
          const isOnline = onlineUserIds.has(member.userId);
          const isMe = member.userId === currentUserId;
          const canManage = isOwner && member.role !== "owner";
          return (
            <li key={member.userId} className="flex items-center gap-3 rounded-md px-2 py-2 hover:bg-neutral-100/70">
              <span className="relative">
                <Avatar name={member.username} src={member.profilePic} userId={member.userId} size="sm" className={isOnline ? "" : "opacity-50"} />
                <span
                  className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-white ${isOnline ? "bg-emerald-500" : "bg-neutral-300"}`}
                  title={isOnline ? "Online" : "Offline"}
                />
              </span>
              <span className="min-w-0 flex-1">
                <span className={`block truncate text-sm ${isOnline ? "text-neutral-900" : "text-neutral-500"}`}>
                  {member.username} {isMe && <span className="text-neutral-400">(you)</span>}
                </span>
              </span>
              {canManage ? (
                <span className="flex items-center gap-1">
                  <select
                    value={member.role}
                    onChange={(event) => onChangeRole(member, event.target.value)}
                    aria-label={`Role of ${member.username}`}
                    className="h-7 rounded-[4px] border border-neutral-300 bg-white px-1.5 text-xs text-neutral-700 focus:border-neutral-900 focus:outline-none"
                  >
                    <option value="editor">Editor</option>
                    <option value="viewer">Viewer</option>
                  </select>
                  <button
                    onClick={() => onRemove(member)}
                    className="rounded p-1 text-neutral-400 hover:bg-red-50 hover:text-red-700"
                    title={`Remove ${member.username}`}
                    aria-label={`Remove ${member.username}`}
                  >
                    <UserMinus className="h-4 w-4" />
                  </button>
                </span>
              ) : (
                <RoleBadge role={member.role} />
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
};

export default ParticipantsPanel;
