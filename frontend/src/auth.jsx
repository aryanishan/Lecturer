import { createContext, useContext, useEffect, useState } from "react";
import { clearAuthToken, getAccountData, getAuthToken, loginAccount, registerAccount, saveAccountData, setAuthToken } from "./services/api";
import { getLocalData, hasLocalData, hydrateLocalData } from "./utils/storage";
const AuthContext = createContext(null);
async function authenticate(action, credentials) {
  const localData = getLocalData(); const result = await action(credentials); setAuthToken(result.token);
  const accountData = await getAccountData(); const data = hasLocalData(accountData) || !hasLocalData(localData) ? accountData : await saveAccountData(localData);
  hydrateLocalData(data); return result.user;
}
function readCachedUser() {
  if (typeof window === "undefined" || !getAuthToken()) return null;
  const saved = window.localStorage.getItem("studyshelf-user");
  if (!saved) return null;
  try {
    return JSON.parse(saved);
  } catch {
    window.localStorage.removeItem("studyshelf-user");
    return null;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => readCachedUser());
  const [isRestoring, setIsRestoring] = useState(() =>
    typeof window !== "undefined" && Boolean(getAuthToken()) && !readCachedUser(),
  );
  useEffect(() => {
    if (!getAuthToken()) {
      window.localStorage.removeItem("studyshelf-user");
      setUser(null);
      return;
    }
    const isPlayerRoute = window.location.pathname === "/player";
    if (!readCachedUser()) {
      setIsRestoring(true);
    }
    getAccountData()
      .then((data) => {
        hydrateLocalData(data, { preserveCurrentPlaylist: isPlayerRoute });
        setUser((prev) => prev || { email: "Account" });
      })
      .catch((error) => {
        if (error?.status === 401) {
          clearAuthToken();
          window.localStorage.removeItem("studyshelf-user");
          setUser(null);
        }
      })
      .finally(() => setIsRestoring(false));
  }, []);
  const value = {
    user,
    isRestoring,
    login: async (credentials) => {
      const u = await authenticate(loginAccount, credentials);
      setUser(u);
      window.localStorage.setItem("studyshelf-user", JSON.stringify(u));
    },
    register: async (credentials) => {
      const u = await authenticate(registerAccount, credentials);
      setUser(u);
      window.localStorage.setItem("studyshelf-user", JSON.stringify(u));
    },
    logout: () => {
      clearAuthToken();
      window.localStorage.removeItem("studyshelf-user");
      setUser(null);
    },
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export function useAuth() { const context = useContext(AuthContext); if (!context) throw new Error("useAuth must be used inside AuthProvider."); return context; }
