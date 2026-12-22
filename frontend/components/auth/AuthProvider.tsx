"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { AuthUser } from "@quizblast/shared";
import { getMe, login as apiLogin, logout as apiLogout } from "@/lib/api";
import {
  AUTH_CHANGE_EVENT,
  clearStoredAuth,
  getAuthToken,
  getStoredUser,
  saveStoredAuth,
  updateStoredUser,
} from "@/lib/auth";
import { getOwnerKey } from "@/lib/owner";
import { resetSocketClient } from "@/lib/socket";

interface AuthContextValue {
  user: AuthUser | null;
  checking: boolean;
  signIn: (username: string, password: string) => Promise<AuthUser>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let active = true;
    const syncFromStorage = () => {
      if (!active) return;
      setUser(getStoredUser());
    };
    window.addEventListener(AUTH_CHANGE_EVENT, syncFromStorage);
    window.addEventListener("storage", syncFromStorage);

    const stored = getStoredUser();
    if (!getAuthToken()) {
      setChecking(false);
    } else {
      setUser(stored);
      void getMe()
        .then((freshUser) => {
          if (!active) return;
          updateStoredUser(freshUser);
          setUser(freshUser);
        })
        .catch(() => {
          // 401s already clear storage via apiFetch; network hiccups keep the
          // cached identity so the UI still knows who is signed in.
        })
        .finally(() => {
          if (active) setChecking(false);
        });
    }

    return () => {
      active = false;
      window.removeEventListener(AUTH_CHANGE_EVENT, syncFromStorage);
      window.removeEventListener("storage", syncFromStorage);
    };
  }, []);

  const signIn = useCallback(async (username: string, password: string) => {
    const session = await apiLogin(username, password, getOwnerKey());
    saveStoredAuth(session);
    resetSocketClient();
    setUser(session.user);
    return session.user;
  }, []);

  const signOut = useCallback(async () => {
    try {
      await apiLogout();
    } catch {
      // Local sign-out should still happen even if the network request fails.
    }
    clearStoredAuth();
    resetSocketClient();
    setUser(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ user, checking, signIn, signOut }),
    [user, checking, signIn, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside <AuthProvider>");
  }
  return ctx;
}
