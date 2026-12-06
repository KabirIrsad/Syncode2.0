import { useState } from "react";
import { CURSOR_COLORS, getCursorColorIndex } from "../../utils/cursorColors";

const SIZES = { xs: "h-7 w-7 text-[12px]", sm: "h-9 w-9 text-[13px]", md: "h-11 w-11 text-[15px]", lg: "h-24 w-24 text-3xl" };

const getInitials = (name = "") => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return (parts[0][0] + (parts[1]?.[0] || "")).toUpperCase();
};

// Shows the profile picture, or the user's initials if there is none (or it fails to load).
// Pass userId so the colour matches that person's live cursor in the editor.
const Avatar = ({ name, src, userId, size = "sm", className = "", title }) => {
  const [failedSrc, setFailedSrc] = useState(null);
  const showImage = src && failedSrc !== src;
  const color = CURSOR_COLORS[getCursorColorIndex(userId || name)];

  return (
    <span
      title={title ?? name}
      style={showImage ? undefined : { backgroundColor: `${color}1f`, color }}
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-mono font-medium ${SIZES[size]} ${showImage ? "bg-neutral-100" : ""} ${className}`}
    >
      {showImage ? (
        <img src={src} alt={name} className="h-full w-full object-cover" referrerPolicy="no-referrer" onError={() => setFailedSrc(src)} />
      ) : (
        getInitials(name)
      )}
    </span>
  );
};

export default Avatar;
