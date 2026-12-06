import { X } from "lucide-react";
import { useEffect } from "react";

const SIZES = { sm: "max-w-md", md: "max-w-xl", lg: "max-w-4xl", xl: "max-w-6xl" };

const Modal = ({ isOpen, onClose, title, description, size = "md", children, footer }) => {
  // Close on Escape.
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (event) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[900] flex animate-fade-in items-center justify-center bg-neutral-900/30 p-4 backdrop-blur-[2px]" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`flex max-h-[90vh] w-full animate-pop-in flex-col rounded-xl border border-neutral-900 bg-white shadow-block-lg ${SIZES[size]}`}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-neutral-200 px-6 py-5">
          <div>
            <h2 className="font-display text-[30px] leading-tight text-neutral-900">{title}</h2>
            {description && <p className="mt-1 text-sm text-neutral-500">{description}</p>}
          </div>
          <button onClick={onClose} className="rounded-md p-1.5 text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-700" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="flex justify-end gap-2 rounded-b-xl border-t border-neutral-200 bg-neutral-50 px-6 py-4">{footer}</div>}
      </div>
    </div>
  );
};

export default Modal;
