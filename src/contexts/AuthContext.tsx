import { authGeneration } from "@/services/restClient";
import { createContext, useContext, useState, useEffect, type ReactNode } from "react";
import type { UserRole } from "@/types";
import {
  DEFAULT_PL_BY_ROLE,
  DEFAULT_TRACK_BY_ROLE,
  type PersonnelLevel,
  type PersonnelTrack,
} from "@/lib/pl";
import {
  ApiError,
  apiRequest,
  clearAuthTokens,
  getAccessToken,
  getRefreshToken,
  setAuthTokens,
} from "@/services/restClient";
import { connectRealtime, disconnectRealtime } from "@/services/realtime";
import { sendPresenceHeartbeat } from "@/services/personnelApi";
import { isDesktopApp } from "@/services/desktop/runtime";
import { useDesktopWorkspace } from "@/components/DesktopWorkspaceGate";

interface AuthState {
  isAuthenticated: boolean;
  userId: string | null;
  username: string;
  role: UserRole;
  personnelLevel: PersonnelLevel;
  track: PersonnelTrack;
  passwordSnapshot?: string;
  setPersonnelLevel: (level: PersonnelLevel) => void;
  setTrack: (track: PersonnelTrack) => void;
  login: (email: string, password: string, turnstileToken?: string) => Promise<void>;
  verifyPassword: (password: string) => boolean;
  register: (email: string, password: string, username: string, turnstileToken?: string) => Promise<void>;
  guestLogin: () => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

const AUTH_KEY = "auth_state"; // localStorage key

interface BackendUser {
  id: string;
  email: string;
  username: string;
  role: UserRole;
  level: PersonnelLevel;
  track: PersonnelTrack;
}

interface AuthResponse {
  token?: string;
  refreshToken?: string;
  user: BackendUser;
}

interface SavedAuth {
  isAuthenticated: boolean;
  userId?: string | null;
  username: string;
  role: UserRole;
  personnelLevel?: PersonnelLevel;
  track?: PersonnelTrack;
  passwordSnapshot?: string;
  token?: string;
  refreshToken?: string;
}

function readSaved(): SavedAuth | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(AUTH_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SavedAuth;
  } catch {
    return null;
  }
}

function writeSavedAuth(next: {
  isAuthenticated: boolean;
  userId: string | null;
  username: string;
  role: UserRole;
  personnelLevel: PersonnelLevel;
  track: PersonnelTrack;
  passwordSnapshot?: string;
}) {
  if (typeof window === "undefined") return;

  try {
    localStorage.setItem(AUTH_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage failures and keep the in-memory auth state working.
  }
}

function normalizeUser(user: BackendUser) {
  const normalizedRole: UserRole =
    user.level >= 7 && user.role === "personel"
      ? "admin"
      : user.role;
  return {
    userId: user.id,
    username: user.username,
    role: normalizedRole,
    personnelLevel: user.level,
    track: user.track,
  };
}

function clearSavedAuth() {
  if (typeof window === "undefined") return;

  try {
    localStorage.removeItem(AUTH_KEY);
  } catch {
    // Ignore storage failures on logout.
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const desktopWorkspace = useDesktopWorkspace();
  const [saved] = useState(() => readSaved());
  const hasDemoToken = Boolean(saved?.token?.startsWith("demo-token-") || saved?.refreshToken?.startsWith("demo-refresh-token"));

  const [isAuthenticated, setIsAuthenticated] = useState(isDesktopApp ? desktopWorkspace.unlocked : saved?.isAuthenticated && !hasDemoToken);
  const [userId, setUserId] = useState<string | null>(isDesktopApp ? "local-author" : (hasDemoToken ? null : (saved?.userId ?? null)));
  const [username, setUsername] = useState(isDesktopApp ? (desktopWorkspace.meta?.profile.username ?? "Local Author") : (hasDemoToken ? "Guest" : (saved?.username ?? "Guest")));
  const [role, setRole] = useState<UserRole>(isDesktopApp ? "author" : (hasDemoToken ? "guest" : (saved?.role ?? "guest")));
  const [personnelLevel, setPersonnelLevel] = useState<PersonnelLevel>(
    isDesktopApp ? 7 : (hasDemoToken ? DEFAULT_PL_BY_ROLE.guest : (saved?.personnelLevel ?? DEFAULT_PL_BY_ROLE[saved?.role ?? "guest"]))
  );
  const [track, setTrack] = useState<PersonnelTrack>(
    isDesktopApp ? (desktopWorkspace.meta?.profile.track ?? "executive") : (hasDemoToken ? DEFAULT_TRACK_BY_ROLE.guest : (saved?.track ?? DEFAULT_TRACK_BY_ROLE[saved?.role ?? "guest"]))
  );

  const [passwordSnapshot, setPasswordSnapshot] = useState(hasDemoToken ? "" : (saved?.passwordSnapshot ?? ""));

  useEffect(() => {
    if (isDesktopApp) return;
    if (!authGeneration() && !getAccessToken() && !getRefreshToken() && saved?.token && !hasDemoToken) {
      setAuthTokens(saved.token, saved.refreshToken);
    }
    const token = getAccessToken();
    if (!token) return;

    if (token?.startsWith("demo-token-")) {
      setIsAuthenticated(false);
      setUserId(null);
      setUsername("Guest");
      setRole("guest");
      setPersonnelLevel(DEFAULT_PL_BY_ROLE.guest);
      setTrack(DEFAULT_TRACK_BY_ROLE.guest);
      setPasswordSnapshot("");
      clearSavedAuth();
      clearAuthTokens();
      return;
    }

    let cancelled = false;
    const generation = authGeneration();
    apiRequest<BackendUser>("/auth/me")
      .then((user) => {
        if (cancelled || generation !== authGeneration()) return;
        const next = normalizeUser(user);
        setIsAuthenticated(true);
        setUserId(next.userId);
        setUsername(next.username);
        setRole(next.role);
        setPersonnelLevel(next.personnelLevel);
        setTrack(next.track);
      })
      .catch((error) => {
        if (cancelled || (generation !== authGeneration() && getAccessToken())) return;
        if (!(error instanceof ApiError) || error.status !== 401) {
          if (!saved?.isAuthenticated) return;
          setIsAuthenticated(true);
          setUserId(saved.userId ?? null);
          setUsername(saved.username);
          setRole(saved.role);
          setPersonnelLevel(saved.personnelLevel ?? DEFAULT_PL_BY_ROLE[saved.role]);
          setTrack(saved.track ?? DEFAULT_TRACK_BY_ROLE[saved.role]);
          setPasswordSnapshot(saved.passwordSnapshot ?? "");
          return;
        }
        setIsAuthenticated(false);
        setUserId(null);
        setUsername("Guest");
        setRole("guest");
        setPersonnelLevel(DEFAULT_PL_BY_ROLE.guest);
        setTrack(DEFAULT_TRACK_BY_ROLE.guest);
        setPasswordSnapshot("");
        clearSavedAuth();
        clearAuthTokens();
      });

    return () => {
      cancelled = true;
    };
  }, [
    saved?.isAuthenticated,
    saved?.passwordSnapshot,
    saved?.personnelLevel,
    saved?.role,
    saved?.token,
    saved?.track,
    saved?.userId,
    saved?.username,
  ]);

  // Save to localStorage whenever auth state changes
  useEffect(() => {
    if (isDesktopApp) return;
    writeSavedAuth({ isAuthenticated, userId, username, role, personnelLevel, track, passwordSnapshot });
  }, [isAuthenticated, userId, username, role, personnelLevel, track, passwordSnapshot]);

  useEffect(() => {
    if (isDesktopApp) return;
    if (hasDemoToken) {
      clearSavedAuth();
      clearAuthTokens();
      disconnectRealtime();
      return;
    }

  }, [hasDemoToken, saved?.refreshToken, saved?.token]);

  useEffect(() => {
    if (isDesktopApp) return;
    if (isAuthenticated && role !== "guest") {
      connectRealtime();
      return;
    }

    disconnectRealtime();
  }, [isAuthenticated, role]);

  useEffect(() => {
    if (isDesktopApp) return;
    if (!isAuthenticated || role === "guest") return;

    let cancelled = false;
    const beat = () =>
      sendPresenceHeartbeat().catch(() => {
        if (cancelled) return;
      });

    void beat();
    const intervalId = window.setInterval(() => {
      void beat();
    }, 30000);

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void beat();
      }
    };

    window.addEventListener("focus", handleVisibility);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      cancelled = true;
      if (intervalId) window.clearInterval(intervalId);
      window.removeEventListener("focus", handleVisibility);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [isAuthenticated, role, username]);

  const applyAuthResponse = (data: AuthResponse, password: string) => {
    if (!data.token) throw new Error("Authentication token missing");
    setAuthTokens(data.token, data.refreshToken);
    const next = normalizeUser(data.user);
    setIsAuthenticated(true);
    setUserId(next.userId);
    setUsername(next.username);
    setRole(next.role);
    setPersonnelLevel(next.personnelLevel);
    setTrack(next.track);
    setPasswordSnapshot(password);
  };

  const login = async (email: string, password: string, turnstileToken?: string) => {
    if (isDesktopApp) throw new Error("Backend login is available from the sync action.");
    const data = await apiRequest<AuthResponse>("/auth/login", {
      method: "POST",
      body: { email: email.trim().toLowerCase(), password, ...(turnstileToken ? { turnstileToken } : {}) },
      auth: false,
    });
    applyAuthResponse(data, password);
  };

  const register = async (email: string, password: string, name: string, turnstileToken?: string) => {
    if (isDesktopApp) throw new Error("Backend registration is unavailable in local-only mode.");
    const data = await apiRequest<AuthResponse>("/auth/register", {
      method: "POST",
      body: {
        email: email.trim().toLowerCase(),
        password,
        username: name.trim() || email.split("@")[0],
        ...(turnstileToken ? { turnstileToken } : {}),
      },
      auth: false,
    });
    if (data.token) {
      applyAuthResponse(data, password);
    } else {
      await login(email, password, turnstileToken);
    }
  };

  const guestLogin = async () => {
    if (isDesktopApp) throw new Error("Guest login is unavailable in local-only mode.");
    const data = await apiRequest<AuthResponse>("/auth/guest", { method: "POST", auth: false });
    applyAuthResponse(data, "");
  };

  const logout = () => {
    if (isDesktopApp) {
      desktopWorkspace.lock();
      return;
    }
    apiRequest("/auth/logout", { method: "POST" }).catch(() => undefined);
    disconnectRealtime();
    setIsAuthenticated(false);
    setUserId(null);
    setUsername("Guest");
    setRole("guest");
    setPersonnelLevel(DEFAULT_PL_BY_ROLE.guest);
    setTrack(DEFAULT_TRACK_BY_ROLE.guest);
    setPasswordSnapshot("");
    clearSavedAuth();
    clearAuthTokens();
  };

  const verifyPassword = (password: string) => Boolean(passwordSnapshot) && passwordSnapshot === password;

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated,
        userId,
        username,
        role,
        personnelLevel,
        track,
        setPersonnelLevel,
        setTrack,
        login,
        register,
        guestLogin,
        logout,
        verifyPassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
