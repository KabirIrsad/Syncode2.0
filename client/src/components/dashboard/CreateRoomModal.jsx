import { Globe, Lock } from "lucide-react";
import { useState } from "react";
import { useToast } from "../../context/ToastContext";
import { collabApi, getErrorMessage } from "../../services/api";
import Button from "../ui/Button";
import Modal from "../ui/Modal";
import TextField from "../ui/TextField";

const OptionCard = ({ selected, onClick, icon: Icon, title, description }) => (
  <button
    type="button"
    onClick={onClick}
    className={`flex flex-1 items-start gap-3 rounded-md border p-3 text-left transition-colors ${
      selected ? "border-neutral-900 bg-neutral-50 ring-1 ring-neutral-900" : "border-neutral-200 hover:border-neutral-400"
    }`}
  >
    {Icon && <Icon className={`mt-0.5 h-4 w-4 ${selected ? "text-accent-600" : "text-neutral-400"}`} />}
    <span>
      <span className="block text-sm font-medium text-neutral-900">{title}</span>
      <span className="block text-xs text-neutral-500">{description}</span>
    </span>
  </button>
);

const CreateRoomModal = ({ isOpen, onClose, onCreated }) => {
  const toast = useToast();
  const [name, setName] = useState("");
  const [visibility, setVisibility] = useState("private");
  const [defaultRole, setDefaultRole] = useState("editor");
  const [error, setError] = useState("");
  const [isCreating, setIsCreating] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!name.trim()) {
      setError("Please give your room a name");
      return;
    }
    setIsCreating(true);
    setError("");
    try {
      const { data } = await collabApi.post("/rooms", { name: name.trim(), visibility, defaultRole });
      toast.success("Room created");
      setName("");
      onCreated(data.room);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Create a new room"
      description="Rooms have a shared editor, chat and whiteboard."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="create-room-form" isLoading={isCreating}>
            Create room
          </Button>
        </>
      }
    >
      <form id="create-room-form" onSubmit={handleSubmit} className="space-y-5">
        <TextField
          id="room-name"
          label="Room name"
          placeholder="e.g. Interview practice"
          maxLength={60}
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={error}
          autoFocus
        />

        <div>
          <p className="mb-1.5 text-[14.5px] font-medium text-neutral-700">Visibility</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <OptionCard selected={visibility === "private"} onClick={() => setVisibility("private")} icon={Lock} title="Private" description="Only people with the invite link" />
            <OptionCard selected={visibility === "public"} onClick={() => setVisibility("public")} icon={Globe} title="Public" description="Anyone with the room ID" />
          </div>
        </div>

        <div>
          <p className="mb-1.5 text-[14.5px] font-medium text-neutral-700">New members join as</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <OptionCard selected={defaultRole === "editor"} onClick={() => setDefaultRole("editor")} title="Editor" description="Can edit code and whiteboard" />
            <OptionCard selected={defaultRole === "viewer"} onClick={() => setDefaultRole("viewer")} title="Viewer" description="Can view and chat only" />
          </div>
        </div>
      </form>
    </Modal>
  );
};

export default CreateRoomModal;
