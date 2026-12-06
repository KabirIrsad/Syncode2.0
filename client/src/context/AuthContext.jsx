import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { authApi, collabApi } from "../services/api";

const AuthContext = createContext(null);

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  // The session lives in an HTTP-only cookie, so we ask the auth service who we are.
  const refreshUser = useCallback(async () => {
    try {
      const { data } = await authApi.get("/me");
      setUser(data.user);
    } catch {
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  // If any API call says the session is no longer valid, sign the user out locally.
  useEffect(() => {
    const onResponseError = (error) => {
      const isAuthCheck = error.config?.url === "/me";
      if (error.response?.status === 401 && !isAuthCheck) setUser(null);
      return Promise.reject(error);
    };
    const authInterceptor = authApi.interceptors.response.use((response) => response, onResponseError);
    const collabInterceptor = collabApi.interceptors.response.use((response) => response, onResponseError);
    return () => {
      authApi.interceptors.response.eject(authInterceptor);
      collabApi.interceptors.response.eject(collabInterceptor);
    };
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.post("/logout");
    } finally {
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, setUser, isLoading, refreshUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
};
