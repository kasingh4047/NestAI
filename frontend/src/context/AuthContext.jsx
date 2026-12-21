import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { authService } from "../services";
import { tokenStorage } from "../services/tokenStorage";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => tokenStorage.user);
  const [checking, setChecking] = useState(Boolean(tokenStorage.token));

  // Re-validate a stored session on first load.
  useEffect(() => {
    if (!tokenStorage.token) return;
    authService
      .me()
      .then((me) => {
        setUser(me);
        tokenStorage.updateUser(me);
      })
      .catch(() => {
        tokenStorage.clear();
        setUser(null);
      })
      .finally(() => setChecking(false));
  }, []);

  useEffect(() => {
    const onUnauthorized = () => setUser(null);
    window.addEventListener("nestai:unauthorized", onUnauthorized);
    return () => window.removeEventListener("nestai:unauthorized", onUnauthorized);
  }, []);

  const login = useCallback(async (credentials, remember) => {
    const { token, user } = await authService.login(credentials);
    tokenStorage.save(token, user, remember);
    setUser(user);
    return user;
  }, []);

  const register = useCallback(async (data) => {
    const { token, user } = await authService.register(data);
    tokenStorage.save(token, user, true);
    setUser(user);
    return user;
  }, []);

  const logout = useCallback(() => {
    tokenStorage.clear();
    setUser(null);
  }, []);

  const value = useMemo(() => ({ user, checking, login, register, logout, isAdmin: user?.role === "ADMIN" }), [user, checking, login, register, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
