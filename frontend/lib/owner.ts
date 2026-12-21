const OWNER_KEY_STORAGE = "quizblast:ownerKey";

export function getOwnerKey(): string {
  if (typeof window === "undefined") {
    return "";
  }
  try {
    const existing = window.localStorage.getItem(OWNER_KEY_STORAGE);
    if (existing && existing.length >= 4) {
      return existing;
    }
    const generated =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? `owner_${crypto.randomUUID()}`
        : `owner_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    window.localStorage.setItem(OWNER_KEY_STORAGE, generated);
    return generated;
  } catch {
    return "owner_fallback_local";
  }
}

export function hostTokenKey(code: string): string {
  return `quizblast:host:${code}`;
}

export function getHostToken(code: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(hostTokenKey(code));
  } catch {
    return null;
  }
}

export function setHostToken(code: string, token: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(hostTokenKey(code), token);
  } catch {
    // Storage quota or private mode — ignore gracefully
  }
}

export function clearHostToken(code: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(hostTokenKey(code));
  } catch {
    // Ignore
  }
}

export function draftStorageKey(quizId: string | null): string {
  return quizId ? `quizblast:draft:${quizId}` : "quizblast:draft:new";
}

export function readDraft<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function writeDraft(key: string, value: unknown): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage failures
  }
}

export function clearDraft(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore
  }
}
