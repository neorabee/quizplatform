export interface PlayerSession {
  playerId: string;
  reconnectToken: string;
  name: string;
  avatarSeed: string;
  role: "player" | "spectator";
}

function playerSessionKey(code: string): string {
  return `quizblast:player:${code}`;
}

export function getPlayerSession(code: string): PlayerSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(playerSessionKey(code));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PlayerSession>;
    if (
      typeof parsed.playerId !== "string" ||
      typeof parsed.reconnectToken !== "string" ||
      typeof parsed.name !== "string" ||
      typeof parsed.avatarSeed !== "string" ||
      (parsed.role !== "player" && parsed.role !== "spectator")
    ) {
      return null;
    }
    return {
      playerId: parsed.playerId,
      reconnectToken: parsed.reconnectToken,
      name: parsed.name,
      avatarSeed: parsed.avatarSeed,
      role: parsed.role,
    };
  } catch {
    return null;
  }
}

export function setPlayerSession(code: string, session: PlayerSession): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(playerSessionKey(code), JSON.stringify(session));
  } catch {
    // Ignore storage failures
  }
}

export function clearPlayerSession(code: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(playerSessionKey(code));
  } catch {
    // Ignore
  }
}
