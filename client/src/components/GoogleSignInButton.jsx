import { useEffect, useRef, useState } from "react";
import { GOOGLE_CLIENT_ID } from "../config";

const GIS_SCRIPT_URL = "https://accounts.google.com/gsi/client";

// Loads the Google Identity Services script once.
let scriptPromise = null;
const loadGoogleScript = () => {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = GIS_SCRIPT_URL;
      script.async = true;
      script.onload = resolve;
      script.onerror = () => {
        scriptPromise = null;
        reject(new Error("Could not load Google sign-in"));
      };
      document.head.appendChild(script);
    });
  }
  return scriptPromise;
};

// Renders Google's official "Continue with Google" button.
// On success Google gives us an ID token (credential) that we send to the auth service.
const GoogleSignInButton = ({ onCredential, disabled }) => {
  const containerRef = useRef(null);
  const callbackRef = useRef(onCredential);
  const [loadError, setLoadError] = useState("");
  const [isReady, setIsReady] = useState(false);

  callbackRef.current = onCredential;

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;
    let cancelled = false;

    // If Google's script is blocked (ad blocker, firewall), show a message instead of an empty space.
    const timeout = setTimeout(() => !cancelled && setLoadError("Google sign-in could not be loaded."), 10000);

    loadGoogleScript()
      .then(() => {
        clearTimeout(timeout);
        if (cancelled || !containerRef.current) return;
        window.google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: (response) => callbackRef.current(response.credential),
        });
        window.google.accounts.id.renderButton(containerRef.current, {
          theme: "outline",
          size: "large",
          text: "continue_with",
          shape: "rectangular",
          width: containerRef.current.offsetWidth || 320,
        });
        setIsReady(true);
      })
      .catch((error) => !cancelled && setLoadError(error.message));

    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, []);

  if (!GOOGLE_CLIENT_ID) {
    return (
      <p className="rounded-md border border-dashed border-neutral-200 px-3 py-2.5 text-center text-xs text-neutral-500">
        Google sign-in is not configured (set <code className="font-mono">VITE_GOOGLE_CLIENT_ID</code>).
      </p>
    );
  }

  return (
    <div className={disabled ? "pointer-events-none opacity-60" : ""}>
      {!isReady && !loadError && <p className="py-2.5 text-center text-xs text-neutral-400">Loading Google sign-in...</p>}
      <div ref={containerRef} className={`w-full justify-center ${isReady ? "flex h-10" : "hidden"}`} />
      {loadError && <p className="mt-2 text-center text-xs text-red-600">{loadError}</p>}
    </div>
  );
};

export default GoogleSignInButton;
