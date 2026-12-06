import { Loader2 } from "lucide-react";

const Spinner = ({ className = "h-5 w-5" }) => <Loader2 className={`animate-spin ${className}`} aria-hidden="true" />;

export const FullPageSpinner = ({ label = "Loading..." }) => (
  <div className="flex h-full min-h-screen flex-col items-center justify-center gap-3 text-neutral-500">
    <Spinner className="h-5 w-5 text-accent-500" />
    <p className="font-mono text-xs">{label}</p>
  </div>
);

export default Spinner;
