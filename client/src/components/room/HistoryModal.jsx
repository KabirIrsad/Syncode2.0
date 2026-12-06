import { History, RotateCcw, Save } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { getLanguage } from "../../constants";
import { useToast } from "../../context/ToastContext";
import { collabApi, getErrorMessage } from "../../services/api";
import { formatDateTime, timeAgo } from "../../utils/format";
import Button from "../ui/Button";
import Modal from "../ui/Modal";
import Spinner from "../ui/Spinner";

const REASON_LABELS = { auto: "Auto-saved", manual: "Saved version", restore: "Before restore" };

// Lists saved versions of the code. Editors can save a version or restore an older one.
const HistoryModal = ({ isOpen, onClose, roomId, canEdit, refreshKey }) => {
  const toast = useToast();
  const [snapshots, setSnapshots] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);

  const loadHistory = useCallback(async () => {
    setIsLoading(true);
    setError("");
    try {
      const { data } = await collabApi.get(`/rooms/${roomId}/history`);
      setSnapshots(data.snapshots);
      setSelectedId((current) => (data.snapshots.some((snapshot) => snapshot.id === current) ? current : data.snapshots[0]?.id ?? null));
    } catch (requestError) {
      setError(getErrorMessage(requestError, "Could not load the history."));
    } finally {
      setIsLoading(false);
    }
  }, [roomId]);

  useEffect(() => {
    if (isOpen) loadHistory();
  }, [isOpen, refreshKey, loadHistory]);

  const saveVersion = async () => {
    setIsSaving(true);
    try {
      await collabApi.post(`/rooms/${roomId}/history`);
      toast.success("Version saved");
    } catch (requestError) {
      toast.error(getErrorMessage(requestError));
    } finally {
      setIsSaving(false);
    }
  };

  const restore = async () => {
    setIsRestoring(true);
    try {
      await collabApi.post(`/rooms/${roomId}/history/${selectedId}/restore`);
      toast.success("Version restored for everyone in the room");
      onClose();
    } catch (requestError) {
      toast.error(getErrorMessage(requestError));
    } finally {
      setIsRestoring(false);
    }
  };

  const selected = snapshots.find((snapshot) => snapshot.id === selectedId);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="xl"
      title="Version history"
      description="Versions are saved automatically every few minutes while you edit (up to 30 per room)."
      footer={
        <>
          {canEdit && (
            <Button variant="secondary" onClick={saveVersion} isLoading={isSaving} className="mr-auto">
              {!isSaving && <Save className="h-4 w-4" />} Save current version
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          {canEdit && (
            <Button onClick={restore} disabled={!selected} isLoading={isRestoring}>
              {!isRestoring && <RotateCcw className="h-4 w-4" />} Restore this version
            </Button>
          )}
        </>
      }
    >
      {isLoading && snapshots.length === 0 ? (
        <div className="flex justify-center py-16 text-neutral-400">
          <Spinner />
        </div>
      ) : error ? (
        <p className="py-10 text-center text-sm text-red-700">{error}</p>
      ) : snapshots.length === 0 ? (
        <div className="flex flex-col items-center py-14 text-center text-neutral-400">
          <History className="h-7 w-7" />
          <p className="mt-3 font-display text-2xl italic text-neutral-700">No saved versions yet</p>
          <p className="text-xs">Versions appear here as the code changes.</p>
        </div>
      ) : (
        <div className="grid h-[60vh] grid-cols-1 gap-4 md:grid-cols-[16rem_1fr]">
          <ul className="max-h-40 space-y-1 overflow-y-auto md:max-h-none">
            {snapshots.map((snapshot) => (
              <li key={snapshot.id}>
                <button
                  onClick={() => setSelectedId(snapshot.id)}
                  className={`w-full rounded-[4px] px-3 py-2 text-left ${snapshot.id === selectedId ? "bg-neutral-100 shadow-[inset_2px_0_0_0_#f4511e]" : "hover:bg-neutral-50"}`}
                >
                  <span className="block text-sm font-medium text-neutral-900" title={formatDateTime(snapshot.createdAt)}>
                    {timeAgo(snapshot.createdAt)}
                  </span>
                  <span className="block truncate font-mono text-[12.5px] text-neutral-500">
                    {REASON_LABELS[snapshot.reason]} · {snapshot.savedBy?.username || "Unknown"} · {getLanguage(snapshot.language).label}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div className="flex min-h-0 flex-col rounded-md border border-neutral-200">
            {selected && (
              <>
                <div className="border-b border-neutral-200 px-3 py-2 font-mono text-[12.5px] text-neutral-500">
                  {formatDateTime(selected.createdAt)} · {selected.code.split("\n").length} lines
                </div>
                <pre className="min-h-0 flex-1 overflow-auto bg-neutral-50 p-3 font-mono text-[14.5px] leading-5 text-neutral-800">{selected.code}</pre>
              </>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
};

export default HistoryModal;
