import { CheckCircle2, KeyRound, LogOut, Mail } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import AppHeader from "../components/AppHeader";
import PasswordModal from "../components/auth/PasswordModal";
import Avatar from "../components/ui/Avatar";
import Button from "../components/ui/Button";
import TextField from "../components/ui/TextField";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { authApi, getErrorMessage } from "../services/api";
import { formatDate } from "../utils/format";

const MethodTag = ({ icon: Icon, children }) => (
  <span className="inline-flex items-center gap-1 rounded-[3px] border border-neutral-300 px-1.5 py-px font-mono text-[11.5px] uppercase tracking-wider">
    {Icon && <Icon className="h-3 w-3" />} {children}
  </span>
);

const Profile = () => {
  const { user, setUser, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [isEditing, setIsEditing] = useState(false);
  const [username, setUsername] = useState(user.username);
  const [profilePic, setProfilePic] = useState(user.profilePic || "");
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isPasswordOpen, setIsPasswordOpen] = useState(false);

  const startEditing = () => {
    setUsername(user.username);
    setProfilePic(user.profilePic || "");
    setError("");
    setIsEditing(true);
  };

  const handleSave = async (event) => {
    event.preventDefault();
    setError("");
    if (username.trim().length < 2) {
      setError("Username must be at least 2 characters");
      return;
    }
    setIsSaving(true);
    try {
      const { data } = await authApi.put("/profile", { username: username.trim(), profilePic: profilePic.trim() });
      setUser(data.user);
      setIsEditing(false);
      toast.success("Profile updated");
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setIsSaving(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    toast.success("You have been signed out.");
    navigate("/login", { replace: true });
  };

  return (
    <div className="min-h-full">
      <AppHeader />
      <main className="mx-auto max-w-3xl px-4 pb-20 pt-10 sm:px-6 sm:pt-14">
        <p className="eyebrow">Account</p>
        <h1 className="mt-3 font-display text-[52px] leading-none text-neutral-900 sm:text-[60px]">Profile</h1>
        <p className="mt-3 text-sm text-neutral-600">Your name and picture are shown to people in your rooms.</p>

        <div className="mt-10 rounded-xl border border-neutral-200 bg-white">
          <div className="flex flex-col items-center gap-4 border-b border-neutral-200 px-6 py-6 sm:flex-row">
            <Avatar name={isEditing ? username : user.username} src={isEditing ? profilePic : user.profilePic} userId={user._id} size="lg" />
            <div className="min-w-0 flex-1 text-center sm:text-left">
              <p className="truncate font-display text-[34px] leading-tight text-neutral-900">{user.username}</p>
              <p className="truncate font-mono text-xs text-neutral-500">{user.email}</p>
              <p className="mt-1 font-mono text-[12.5px] text-neutral-400">Member since {formatDate(user.createdAt)}</p>
            </div>
            {!isEditing && (
              <Button variant="secondary" onClick={startEditing}>
                Edit profile
              </Button>
            )}
          </div>

          {isEditing ? (
            <form onSubmit={handleSave} className="space-y-4 px-6 py-6">
              <TextField id="username" label="Username" maxLength={30} value={username} onChange={(event) => setUsername(event.target.value)} />
              <TextField
                id="profile-pic"
                label="Profile picture URL"
                placeholder="https://..."
                value={profilePic}
                onChange={(event) => setProfilePic(event.target.value)}
                help="Leave empty to use your initials."
              />
              <TextField id="email" label="Email" value={user.email} disabled help="Your email is used to sign in and cannot be changed." />
              {error && <p className="text-[14.5px] text-red-700">{error}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="secondary" type="button" onClick={() => setIsEditing(false)} disabled={isSaving}>
                  Cancel
                </Button>
                <Button type="submit" isLoading={isSaving}>
                  Save changes
                </Button>
              </div>
            </form>
          ) : (
            <dl className="divide-y divide-neutral-200 px-6 text-sm">
              <div className="flex justify-between gap-4 py-3">
                <dt className="self-center font-mono text-[12.5px] uppercase tracking-wider text-neutral-500">Username</dt>
                <dd className="truncate font-medium text-neutral-900">{user.username}</dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="self-center font-mono text-[12.5px] uppercase tracking-wider text-neutral-500">Email</dt>
                <dd className="flex items-center gap-1.5 truncate font-medium text-neutral-900">
                  {user.email}
                  {user.isEmailVerified && <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-label="Verified" />}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="self-center font-mono text-[12.5px] uppercase tracking-wider text-neutral-500">Sign-in methods</dt>
                <dd className="flex flex-wrap items-center justify-end gap-1.5 text-neutral-700">
                  <MethodTag icon={Mail}>Email code</MethodTag>
                  {user.hasPassword && <MethodTag icon={KeyRound}>Password + code</MethodTag>}
                  {user.hasGoogle && <MethodTag>Google + code</MethodTag>}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="self-center font-mono text-[12.5px] uppercase tracking-wider text-neutral-500">Password</dt>
                <dd className="flex items-center gap-3">
                  <span className="text-neutral-700">{user.hasPassword ? "••••••••" : "Not set"}</span>
                  <Button variant="secondary" size="sm" onClick={() => setIsPasswordOpen(true)}>
                    {user.hasPassword ? "Change" : "Set a password"}
                  </Button>
                </dd>
              </div>
            </dl>
          )}
        </div>

        <div className="mt-6 flex items-center justify-between rounded-xl border border-neutral-200 bg-white/60 px-6 py-5">
          <div>
            <p className="text-sm font-medium text-neutral-900">Sign out</p>
            <p className="text-sm text-neutral-500">End your session on this device.</p>
          </div>
          <Button variant="secondary" onClick={handleLogout}>
            <LogOut className="h-4 w-4" /> Sign out
          </Button>
        </div>
      </main>

      <PasswordModal
        isOpen={isPasswordOpen}
        onClose={() => setIsPasswordOpen(false)}
        user={user}
        onDone={(data) => {
          setUser(data.user);
          setIsPasswordOpen(false);
          toast.success(user.hasPassword ? "Password changed" : "Password set. You can now sign in with it.");
        }}
      />
    </div>
  );
};

export default Profile;
