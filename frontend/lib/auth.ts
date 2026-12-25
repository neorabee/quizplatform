import type { AuthUser } from "@quizblast/shared";

const AUTH_STORAGE = "quizblast:auth";
export const AUTH_CHANGE_EVENT = "quizblast:auth-changed";

export interface StoredAuth {
  token: string;
  user: AuthUser;
}

function isStoredAuth(value: unknown): value is StoredAuth {
  if (!value || typeof value !== "object") return false;
  const candidate = value as { token?: unknown; user?: unknown };
  if (typeof candidate.token !== "string" || candidate.token.length < 1) return false;
  if (!candidate.user || typeof candidate.user !== "object") return false;
  const user = candidate.user as { id?: unknown; username?: unknown; createdAt?: unknown };
  return (
    typeof user.id === "string" &&
    typeof user.username === "string" &&
    typeof user.createdAt === "string"
  );
}

function emitAuthChange(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
}

export function getStoredAuth(): StoredAuth | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isStoredAuth(parsed)) return null;
    return {
      token: parsed.token,
      user: { ...parsed.user, isAdmin: parsed.user.isAdmin === true },
    };
  } catch {
    return null;
  }
}

export function getAuthToken(): string | null {
  return getStoredAuth()?.token ?? null;
}

export function getStoredUser(): AuthUser | null {
  return getStoredAuth()?.user ?? null;
}

export function saveStoredAuth(auth: StoredAuth): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(AUTH_STORAGE, JSON.stringify(auth));
  } catch {
    // Storage quota or private mode - session still lives in React state.
  }
  emitAuthChange();
}

export function updateStoredUser(user: AuthUser): void {
  const current = getStoredAuth();
  if (!current) return;
  saveStoredAuth({ ...current, user });
}

export function clearStoredAuth(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(AUTH_STORAGE);
  } catch {
    // Ignore storage failures
  }
  emitAuthChange();
}
