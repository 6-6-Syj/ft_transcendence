import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { fetchMyProfile, refresh } from "../api/auth";

export interface User {
  id: number;
  username: string;
  email: string;
  avatarUrl?: string;
}

interface AuthContextType {
  user: User | null;
  authed: boolean;
  loading: boolean;
  initializing: boolean;
  accessToken: string | null;
  login: (userData: User, token?: string) => void;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  updateUser: (data: Partial<User>) => void;
}

type SessionSnapshot = {
  user: User;
  accessToken: string;
};

const AuthContext = createContext<AuthContextType | null>(null);

// Non-httpOnly cookie set by the backend alongside the real (httpOnly)
// refresh token, with the same lifetime. Its presence just hints that a
// session might exist
function hasSessionHint(): boolean {
  return document.cookie
    .split("; ")
    .some((cookie) => cookie.startsWith("hasSession="));
}

function getTokenExpiryMs(token: string): number | null {
  try {
    const payload = JSON.parse(atob(token.split(".")[1])) as { exp?: number };
    return payload.exp ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

const REFRESH_MARGIN_MS = 60_000;

let bootstrapSessionPromise: Promise<SessionSnapshot> | null = null;

async function loadSessionFromCookie(): Promise<SessionSnapshot> {
  if (!bootstrapSessionPromise) {
    bootstrapSessionPromise = (async () => {
      const tokens = await refresh();
      const userData = await fetchMyProfile(tokens.accessToken);

      return {
        user: userData,
        accessToken: tokens.accessToken,
      };
    })().finally(() => {
      bootstrapSessionPromise = null;
    });
  }

  return bootstrapSessionPromise;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authed, setAuthed] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [initializing, setInitializing] = useState<boolean>(true);
  const [accessToken, setAccessToken] = useState<string | null>(null);

  const clearSession = useCallback(() => {
    setUser(null);
    setAuthed(false);
    setAccessToken(null);
  }, []);

  const applySession = useCallback((session: SessionSnapshot) => {
    setAccessToken(session.accessToken);
    setUser(session.user);
    setAuthed(true);
  }, []);

  const refreshSession = useCallback(async () => {
    setLoading(true);
    try {
      const session = await loadSessionFromCookie();
      applySession(session);
    } catch (e) {
      clearSession();
      throw e;
    } finally {
      setLoading(false);
    }
  }, [applySession, clearSession]);

  useEffect(() => {
    if (!hasSessionHint()) {
      setInitializing(false);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        await refreshSession();
      } catch {
      } finally {
        if (!cancelled) setInitializing(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshSession]);

  useEffect(() => {
    if (!accessToken) return;

    const expiry = getTokenExpiryMs(accessToken);
    if (!expiry) return;

    const jitter = Math.random() * 15_000;
    const delay = Math.max(
      expiry - Date.now() - REFRESH_MARGIN_MS - jitter,
      5_000,
    );

    const timer = setTimeout(() => {
      refresh()
        .then((tokens) => setAccessToken(tokens.accessToken))
        .catch(() => clearSession());
    }, delay);

    return () => clearTimeout(timer);
  }, [accessToken, clearSession]);

  const login = useCallback((userData: User, token?: string) => {
    setUser(userData);
    setAuthed(true);
    if (token) setAccessToken(token);
  }, []);

  const logout = useCallback(async () => {
    try {
      if (accessToken) {
        await fetch("/auth/logout", {
          method: "POST",
          credentials: "include",
          headers: {
            Authorization: "Bearer " + accessToken,
          },
        });
      }
    } catch {
    } finally {
      clearSession();
    }
  }, [accessToken, clearSession]);

  const updateUser = useCallback((data: Partial<User>) => {
    setUser((prevUser) => (prevUser ? { ...prevUser, ...data } : prevUser));
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        authed,
        loading,
        initializing,
        accessToken,
        login,
        logout,
        refreshSession,
        updateUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used in AuthProvider");
  return context;
}
