import { CheckCircle2, Info, X, XCircle } from "lucide-react";
import { createContext, useCallback, useContext, useMemo, useState } from "react";

const ToastContext = createContext(null);

// Usage: const toast = useToast(); toast.success("Saved"); toast.error("Oops"); toast.info("Hi");
// eslint-disable-next-line react-refresh/only-export-components
export const useToast = () => useContext(ToastContext);

const STYLES = {
  success: { icon: CheckCircle2, color: "text-emerald-600" },
  error: { icon: XCircle, color: "text-red-600" },
  info: { icon: Info, color: "text-neutral-900" },
};

let nextId = 1;

export const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const show = useCallback(
    (type, message, duration = 3000) => {
      const id = nextId++;
      setToasts((current) => [...current.slice(-3), { id, type, message }]);
      setTimeout(() => dismiss(id), duration);
    },
    [dismiss]
  );

  // A stable object, so components can safely use `toast` in effect dependencies.
  const api = useMemo(
    () => ({
      success: (message) => show("success", message),
      error: (message) => show("error", message, 4500),
      info: (message) => show("info", message),
    }),
    [show]
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[1000] flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2">
        {toasts.map((toast) => {
          const { icon: Icon, color } = STYLES[toast.type];
          return (
            <div
              key={toast.id}
              role="status"
              className="pointer-events-auto flex items-start gap-3 rounded-md border border-neutral-900 bg-white px-4 py-3 text-sm shadow-[2px_2px_0_0_#1b1a17]"
            >
              <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${color}`} />
              <p className="flex-1 text-neutral-700">{toast.message}</p>
              <button onClick={() => dismiss(toast.id)} className="text-neutral-400 hover:text-neutral-600" aria-label="Dismiss">
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};
