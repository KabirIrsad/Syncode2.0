import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// In development the Vite server plays the role of the gateway: it forwards each
// path to the service that owns it, so the browser uses one address, as in Docker.
// More specific paths must come first.
const AUTH = process.env.AUTH_SERVICE_URL || "http://localhost:5001";
const COLLAB = process.env.COLLAB_SERVICE_URL || "http://localhost:5002";
const EXECUTION = process.env.EXECUTION_SERVICE_URL || "http://localhost:5003";

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api/auth": { target: AUTH, xfwd: true },
      "/api/execute": { target: EXECUTION, xfwd: true },
      "/api": { target: COLLAB, xfwd: true },
      "/socket.io": { target: COLLAB, ws: true, xfwd: true },
    },
  },
  optimizeDeps: {
    // @tldraw/assets uses "?url" imports that break when Vite pre-bundles it in dev mode.
    exclude: ["@tldraw/assets"],
  },
  build: {
    chunkSizeWarningLimit: 3000, // Monaco and tldraw are large libraries
  },
});
