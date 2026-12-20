export type QuestionType = "mcq" | "tf" | "multi" | "image";

export const ANSWER_GRACE_MS = 300;
export const MAX_STREAK_BONUS_STEPS = 5;
export const STREAK_STEP_POINTS = 100;

export interface ScoreCalculationInput {
  questionType: QuestionType;
  correctOptions: number[];
  choice: number[];
  /** Server-computed elapsed ms: serverReceivedAt - startsAt */
  responseMs: number;
  /** Question duration in ms */
  timeLimitMs: number;
  /** Consecutive correct streak BEFORE this question */
  currentStreak: number;
}

export interface ScoreCalculationResult {
  accepted: boolean;
  late: boolean;
  isCorrect: boolean;
  basePoints: number;
  streakBonus: number;
  points: number;
  nextStreak: number;
}

export function isWithinGraceWindow(responseMs: number, timeLimitMs: number): boolean {
  return responseMs <= timeLimitMs + ANSWER_GRACE_MS;
}

export function calculateTimeBasePoints(responseMs: number, timeLimitMs: number): number {
  const safeLimit = Math.max(1, timeLimitMs);
  const clampedMs = Math.max(0, Math.min(safeLimit, responseMs));
  // 500..1000 linear speed curve per project.md §7.4
  return Math.round(1000 * (1 - clampedMs / safeLimit / 2));
}

export function calculateAnswerScore(input: ScoreCalculationInput): ScoreCalculationResult {
  const { questionType, correctOptions, choice, responseMs, timeLimitMs, currentStreak } = input;

  if (!isWithinGraceWindow(responseMs, timeLimitMs)) {
    return {
      accepted: false,
      late: true,
      isCorrect: false,
      basePoints: 0,
      streakBonus: 0,
      points: 0,
      nextStreak: 0,
    };
  }

  const uniqueChoices = Array.from(new Set(choice));
  const correctSet = new Set(correctOptions);
  const totalCorrect = Math.max(1, correctSet.size);
  const rawTimeBase = calculateTimeBasePoints(responseMs, timeLimitMs);

  if (questionType === "multi") {
    let correctPicked = 0;
    let wrongPicked = 0;
    for (const picked of uniqueChoices) {
      if (correctSet.has(picked)) {
        correctPicked += 1;
      } else {
        wrongPicked += 1;
      }
    }

    const fraction = Math.max(0, (correctPicked - wrongPicked) / totalCorrect);
    const basePoints = Math.round(rawTimeBase * fraction);
    const exactMatch =
      correctPicked === correctSet.size && wrongPicked === 0 && correctSet.size > 0;
    const streakBonus = exactMatch
      ? Math.min(Math.max(0, currentStreak), MAX_STREAK_BONUS_STEPS) * STREAK_STEP_POINTS
      : 0;
    const nextStreak = exactMatch ? Math.max(0, currentStreak) + 1 : 0;

    return {
      accepted: true,
      late: false,
      isCorrect: exactMatch,
      basePoints,
      streakBonus,
      points: basePoints + streakBonus,
      nextStreak,
    };
  }

  // Single-choice questions (mcq, tf, image)
  const pickedSingle = uniqueChoices.length === 1 ? uniqueChoices[0] : undefined;
  const isCorrect =
    pickedSingle !== undefined && uniqueChoices.length === 1 && correctSet.has(pickedSingle);

  const basePoints = isCorrect ? rawTimeBase : 0;
  const streakBonus = isCorrect
    ? Math.min(Math.max(0, currentStreak), MAX_STREAK_BONUS_STEPS) * STREAK_STEP_POINTS
    : 0;
  const nextStreak = isCorrect ? Math.max(0, currentStreak) + 1 : 0;

  return {
    accepted: true,
    late: false,
    isCorrect,
    basePoints,
    streakBonus,
    points: basePoints + streakBonus,
    nextStreak,
  };
}
