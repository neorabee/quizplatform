import type { RoomPhase } from "@quizblast/shared";

const VALID_TRANSITIONS: Record<RoomPhase, readonly RoomPhase[]> = {
  LOBBY: ["COUNTDOWN", "ENDED"],
  COUNTDOWN: ["QUESTION_ACTIVE", "QUESTION_RESULT", "PODIUM", "ENDED"],
  QUESTION_ACTIVE: ["QUESTION_RESULT", "PODIUM", "ENDED"],
  QUESTION_RESULT: ["LEADERBOARD", "COUNTDOWN", "PODIUM", "ENDED"],
  LEADERBOARD: ["COUNTDOWN", "PODIUM", "ENDED"],
  PODIUM: ["ENDED"],
  ENDED: [],
};

export function canTransitionPhase(from: RoomPhase, to: RoomPhase): boolean {
  return VALID_TRANSITIONS[from].includes(to);
}

export function assertValidTransition(from: RoomPhase, to: RoomPhase): void {
  if (!canTransitionPhase(from, to)) {
    throw new Error(`Invalid room phase transition: ${from} -> ${to}`);
  }
}

export function isPausablePhase(phase: RoomPhase): boolean {
  return phase === "COUNTDOWN" || phase === "QUESTION_ACTIVE";
}
