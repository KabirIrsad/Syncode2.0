import { MessageSquare, Send, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatTime } from "../../utils/format";
import { CURSOR_COLORS, getCursorColorIndex } from "../../utils/cursorColors";
import Avatar from "../ui/Avatar";

// Messages read like a log: name (in the person's cursor colour), time, then the text.
const ChatMessage = ({ message, isOwn, canDelete, onDelete }) => (
  <div className="group flex gap-2.5">
    <Avatar name={message.senderName} src={message.senderPic} userId={message.senderId} size="xs" className="mt-0.5" />
    <div className="min-w-0 flex-1">
      <div className="flex items-baseline gap-2">
        <span className="truncate text-[14.5px] font-medium" style={{ color: CURSOR_COLORS[getCursorColorIndex(message.senderId)] }}>
          {isOwn ? "You" : message.senderName}
        </span>
        <span className="font-mono text-[11.5px] text-neutral-400">{formatTime(message.createdAt)}</span>
        {canDelete && (
          <button
            onClick={() => onDelete(message.id)}
            className="ml-auto text-neutral-300 opacity-0 hover:text-red-600 focus:opacity-100 group-hover:opacity-100"
            aria-label="Delete message"
            title="Delete message"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        )}
      </div>
      <p className="mt-0.5 whitespace-pre-wrap break-words text-[15px] leading-relaxed text-neutral-800">{message.content}</p>
    </div>
  </div>
);

const ChatPanel = ({ messages, currentUserId, isOwner, hasMore, onLoadMore, onSend, onDelete }) => {
  const [draft, setDraft] = useState("");
  const listRef = useRef(null);
  const lastMessageId = messages[messages.length - 1]?.id;

  // Scroll to the newest message when one arrives.
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [lastMessageId]);

  const handleSubmit = (event) => {
    event.preventDefault();
    const content = draft.trim();
    if (!content) return;
    onSend(content);
    setDraft("");
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div ref={listRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
        {hasMore && (
          <button onClick={onLoadMore} className="mx-auto block font-mono text-[12.5px] text-neutral-500 underline decoration-neutral-300 underline-offset-4 hover:text-neutral-900">
            Load earlier messages
          </button>
        )}
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center text-neutral-400">
            <MessageSquare className="h-7 w-7" />
            <p className="mt-3 font-display text-2xl italic text-neutral-700">No messages yet</p>
            <p className="mt-1 text-xs">Say hi to your teammates.</p>
          </div>
        ) : (
          messages.map((message) => (
            <ChatMessage
              key={message.id}
              message={message}
              isOwn={message.senderId === currentUserId}
              canDelete={message.senderId === currentUserId || isOwner}
              onDelete={onDelete}
            />
          ))
        )}
      </div>

      <form onSubmit={handleSubmit} className="flex items-center gap-2 border-t border-neutral-200 p-3">
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          maxLength={2000}
          placeholder="Write a message..."
          aria-label="Message"
          className="h-10 min-w-0 flex-1 rounded-md border border-neutral-300 bg-white px-3 text-sm placeholder:text-neutral-400 focus:border-neutral-900 focus:outline-none focus:ring-2 focus:ring-accent-100"
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-neutral-900 text-neutral-50 transition-colors hover:bg-neutral-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-400 focus-visible:ring-offset-1 disabled:bg-neutral-200 disabled:text-neutral-400"
          aria-label="Send message"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
};

export default ChatPanel;
