import { Check, Copy, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { useToast } from "../../context/ToastContext";
import { collabApi, getErrorMessage } from "../../services/api";
import { copyToClipboard } from "../../utils/clipboard";
import Button from "../ui/Button";
import Modal from "../ui/Modal";
import Spinner from "../ui/Spinner";

const CopyField = ({ label, value }) => {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    if (await copyToClipboard(value)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  };
  return (
    <div>
      <p className="mb-1.5 text-[14.5px] font-medium text-neutral-700">{label}</p>
      <div className="flex gap-2">
        <input readOnly value={value} onFocus={(event) => event.target.select()} className="h-10 min-w-0 flex-1 rounded-md border border-neutral-300 bg-neutral-50 px-3 font-mono text-xs text-neutral-700" />
        <Button variant="secondary" onClick={copy} aria-label={`Copy ${label}`}>
          {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
    </div>
  );
};

const SelectField = ({ label, value, onChange, options, disabled }) => (
  <label className="block">
    <span className="mb-1.5 block text-[14.5px] font-medium text-neutral-700">{label}</span>
    <select
      value={value}
      onChange={(event) => onChange(event.target.value)}
      disabled={disabled}
      className="h-10 w-full rounded-md border border-neutral-300 bg-white px-3 font-mono text-[14.5px] text-neutral-800 focus:border-neutral-900 focus:outline-none focus:ring-2 focus:ring-accent-100"
    >
      {options.map(([optionValue, optionLabel]) => (
        <option key={optionValue} value={optionValue}>
          {optionLabel}
        </option>
      ))}
    </select>
  </label>
);

// Shows the invitation link. The owner can also change who can join and reset the link.
const InviteModal = ({ isOpen, onClose, room, myRole, onRoomUpdated }) => {
  const toast = useToast();
  const [inviteCode, setInviteCode] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const canInvite = myRole === "owner" || myRole === "editor";
  const isOwner = myRole === "owner";

  useEffect(() => {
    if (!isOpen || !canInvite) return;
    setIsLoading(true);
    collabApi
      .post(`/rooms/${room.roomId}/invite`)
      .then(({ data }) => setInviteCode(data.inviteCode))
      .catch((error) => toast.error(getErrorMessage(error)))
      .finally(() => setIsLoading(false));
  }, [isOpen, canInvite, room.roomId, toast]);

  const resetLink = async () => {
    setIsUpdating(true);
    try {
      const { data } = await collabApi.post(`/rooms/${room.roomId}/invite`, { regenerate: true });
      setInviteCode(data.inviteCode);
      toast.success("New invite link created. The old link no longer works.");
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setIsUpdating(false);
    }
  };

  const updateSetting = async (changes) => {
    setIsUpdating(true);
    try {
      const { data } = await collabApi.patch(`/rooms/${room.roomId}`, changes);
      onRoomUpdated(data.room);
      toast.success("Room settings updated");
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setIsUpdating(false);
    }
  };

  const inviteLink = `${window.location.origin}/join/${room.roomId}?code=${inviteCode}`;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Invite people" description={`Share this room: ${room.name}`}>
      <div className="space-y-5">
        {canInvite ? (
          isLoading ? (
            <div className="flex justify-center py-6 text-neutral-400">
              <Spinner />
            </div>
          ) : (
            <div>
              <CopyField label="Invite link" value={inviteLink} />
              <p className="mt-1.5 text-xs text-neutral-500">
                People who open this link join as <span className="font-medium">{room.defaultRole === "viewer" ? "viewers" : "editors"}</span>.
              </p>
            </div>
          )
        ) : (
          <p className="rounded-md border border-dashed border-neutral-300 px-3 py-2 text-sm text-neutral-600">
            Only the owner and editors can share invite links.
            {room.visibility === "public" && " This room is public, so you can share the room ID below."}
          </p>
        )}

        {(room.visibility === "public" || canInvite) && <CopyField label="Room ID" value={room.roomId} />}

        {isOwner && (
          <div className="space-y-4 border-t border-neutral-200 pt-5">
            <p className="eyebrow">Room settings</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                label="Visibility"
                value={room.visibility}
                disabled={isUpdating}
                onChange={(visibility) => updateSetting({ visibility })}
                options={[["private", "Private (invite link only)"], ["public", "Public (anyone with the ID)"]]}
              />
              <SelectField
                label="New members join as"
                value={room.defaultRole}
                disabled={isUpdating}
                onChange={(defaultRole) => updateSetting({ defaultRole })}
                options={[["editor", "Editor"], ["viewer", "Viewer"]]}
              />
            </div>
            <Button variant="secondary" size="sm" onClick={resetLink} disabled={isUpdating}>
              <RefreshCw className="h-3.5 w-3.5" /> Reset invite link
            </Button>
          </div>
        )}
      </div>
    </Modal>
  );
};

export default InviteModal;
