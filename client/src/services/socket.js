import { io } from "socket.io-client";

// Connects to the collaboration service through the gateway (same address as the page).
// The browser sends the HTTP-only auth cookie, which the server verifies.
export const initSocket = () =>
  io({
    transports: ["websocket"],
    withCredentials: true,
    forceNew: true,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
  });
