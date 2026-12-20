export const ROOM_CODE_LENGTH = 6;
export const MAX_PLAYER_NAME_LENGTH = 20;

export function generateUniqueRoomCode(
  isTaken: (code: string) => boolean,
  randomInt: (min: number, maxExclusive: number) => number = (min, max) =>
    Math.floor(Math.random() * (max - min)) + min,
  maxAttempts = 200,
): string {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const num = randomInt(100000, 1000000);
    const code = String(num).padStart(ROOM_CODE_LENGTH, "0");
    if (!isTaken(code)) {
      return code;
    }
  }
  throw new Error("Unable to allocate unique 6-digit room code");
}

export function formatRoomCode(code: string): string {
  const digits = code.replace(/\D/g, "").slice(0, 6);
  if (digits.length <= 3) return digits;
  return `${digits.slice(0, 3)} ${digits.slice(3)}`;
}

const BLOCKED_WORDS = ["fuck", "shit", "bitch", "asshole", "nigger", "faggot", "cunt"];

export function sanitizePlayerName(raw: string): string {
  // Collapse whitespace, strip control chars
  const withoutControl = Array.from(raw)
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code >= 32 && code !== 127;
    })
    .join("");
  const cleaned = withoutControl.replace(/\s+/g, " ").trim().slice(0, MAX_PLAYER_NAME_LENGTH);

  if (!cleaned) {
    return "Player";
  }

  const lower = cleaned.toLowerCase();
  for (const word of BLOCKED_WORDS) {
    if (lower.includes(word)) {
      return " CheekyQuizzer".trim();
    }
  }

  return cleaned;
}

export function resolveUniquePlayerName(desiredRaw: string, existingNames: string[]): string {
  const base = sanitizePlayerName(desiredRaw);
  const takenLower = new Set(existingNames.map((n) => n.toLowerCase()));

  if (!takenLower.has(base.toLowerCase())) {
    return base;
  }

  let suffix = 2;
  while (suffix < 1000) {
    const suffixText = ` ${suffix}`;
    const trimmedBase = base
      .slice(0, Math.max(1, MAX_PLAYER_NAME_LENGTH - suffixText.length))
      .trim();
    const candidate = `${trimmedBase}${suffixText}`;
    if (!takenLower.has(candidate.toLowerCase())) {
      return candidate;
    }
    suffix += 1;
  }

  return `${base.slice(0, 14)} ${Date.now() % 10000}`;
}
