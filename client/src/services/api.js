import axios from "axios";

// One client per backend service; the gateway routes each path to its service.
export const authApi = axios.create({ baseURL: "/api/auth", withCredentials: true });
export const collabApi = axios.create({ baseURL: "/api", withCredentials: true });
export const executionApi = axios.create({ baseURL: "/api/execute", withCredentials: true });

// Turns an axios error into a message we can show to the user.
export const getErrorMessage = (error, fallback = "Something went wrong. Please try again.") => {
  if (error?.response?.data?.error) return error.response.data.error;
  if (error?.code === "ERR_NETWORK") return "Cannot reach the server. Is it running?";
  return fallback;
};
