export interface PlayedGameEntry {
  playerId: string;
  code: string;
  name: string;
  quizTitle: string;
  placement: number;
  score: number;
  /** Player reconnect token used as proof for /history/player/:playerId. */
  historyToken?: string;
  savedAt: number;
}

const STORAGE_KEY = "quizblast:playedGames";

export function getPlayedGames(): PlayedGameEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const entries: PlayedGameEntry[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const entry = item as Partial<PlayedGameEntry>;
      if (
        typeof entry.playerId === "string" &&
        typeof entry.code === "string" &&
        typeof entry.name === "string" &&
        typeof entry.quizTitle === "string" &&
        typeof entry.placement === "number" &&
        typeof entry.score === "number"
      ) {
        entries.push({
          playerId: entry.playerId,
          code: entry.code,
          name: entry.name,
          quizTitle: entry.quizTitle,
          placement: entry.placement,
          score: entry.score,
          ...(typeof entry.historyToken === "string"
            ? { historyToken: entry.historyToken }
            : {}),
          savedAt: typeof entry.savedAt === "number" ? entry.savedAt : Date.now(),
        });
      }
    }
    return entries;
  } catch {
    return [];
  }
}

export function recordPlayedGame(
  entry: Omit<PlayedGameEntry, "savedAt"> & { savedAt?: number },
): void {
  if (typeof window === "undefined") return;
  try {
    const existing = getPlayedGames().filter((item) => item.playerId !== entry.playerId);
    const next: PlayedGameEntry[] = [
      {
        ...entry,
        savedAt: entry.savedAt ?? Date.now(),
      },
      ...existing,
    ].slice(0, 50);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage failures
  }
}
