import { ChevronDown, LayoutGrid, LogOut, UserRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import Avatar from "./ui/Avatar";

const ProfileMenu = () => {
  const { user, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef(null);

  // Close the menu when clicking outside of it.
  useEffect(() => {
    if (!isOpen) return undefined;
    const onClick = (event) => !menuRef.current?.contains(event.target) && setIsOpen(false);
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [isOpen]);

  const handleLogout = async () => {
    await logout();
    toast.success("You have been signed out.");
    navigate("/login", { replace: true });
  };

  const itemClass = "flex w-full items-center gap-2 rounded-[4px] px-2.5 py-2 text-sm text-neutral-700 hover:bg-neutral-100";

  return (
    <div className="relative" ref={menuRef}>
      <button
        onClick={() => setIsOpen((open) => !open)}
        className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 hover:bg-neutral-100"
        aria-haspopup="menu"
        aria-expanded={isOpen}
      >
        <Avatar name={user.username} src={user.profilePic} userId={user._id} size="sm" />
        <span className="hidden max-w-[10rem] truncate text-sm font-medium text-neutral-700 sm:block">{user.username}</span>
        <ChevronDown className="h-4 w-4 text-neutral-400" />
      </button>

      {isOpen && (
        <div role="menu" className="absolute right-0 z-50 mt-2 w-64 animate-pop-in rounded-xl border border-neutral-900 bg-white p-1.5 shadow-block">
          <div className="border-b border-neutral-100 px-3 pb-2.5 pt-2">
            <p className="truncate text-sm font-medium text-neutral-900">{user.username}</p>
            <p className="truncate font-mono text-[12.5px] text-neutral-500">{user.email}</p>
          </div>
          <div className="pt-1">
            <Link to="/" className={itemClass} onClick={() => setIsOpen(false)}>
              <LayoutGrid className="h-4 w-4 text-neutral-400" /> Dashboard
            </Link>
            <Link to="/profile" className={itemClass} onClick={() => setIsOpen(false)}>
              <UserRound className="h-4 w-4 text-neutral-400" /> Profile
            </Link>
            <button onClick={handleLogout} className={`${itemClass} text-red-700 hover:bg-red-50`}>
              <LogOut className="h-4 w-4" /> Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProfileMenu;
