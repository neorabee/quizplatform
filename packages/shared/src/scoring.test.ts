import { describe, expect, it } from "vitest";
import {
  ANSWER_GRACE_MS,
  calculateAnswerScore,
  calculateTimeBasePoints,
  formatRoomCode,
  generateUniqueRoomCode,
  isWithinGraceWindow,
  resolveUniquePlayerName,
  sanitizePlayerName,
} from "./index.js";

describe("scoring (§7.4)", () => {
  const timeLimitMs = 20_000;

  it("awards 1000 base at 0ms for single-choice correct", () => {
    const res = calculateAnswerScore({
      questionType: "mcq",
      correctOptions: [1],
      choice: [1],
      responseMs: 0,
      timeLimitMs,
      currentStreak: 0,
    });
    expect(res).toMatchObject({
      accepted: true,
      late: false,
      isCorrect: true,
      basePoints: 1000,
      streakBonus: 0,
      points: 1000,
      nextStreak: 1,
    });
  });

  it("awards 750 base at half time and 500 at exactly timeLimitMs", () => {
    const half = calculateAnswerScore({
      questionType: "mcq",
      correctOptions: [0],
      choice: [0],
      responseMs: 10_000,
      timeLimitMs,
      currentStreak: 0,
    });
    expect(half.basePoints).toBe(750);
    expect(half.points).toBe(750);

    const atLimit = calculateAnswerScore({
      questionType: "mcq",
      correctOptions: [0],
      choice: [0],
      responseMs: timeLimitMs,
      timeLimitMs,
      currentStreak: 0,
    });
    expect(atLimit.accepted).toBe(true);
    expect(atLimit.basePoints).toBe(500);
    expect(atLimit.points).toBe(500);
  });

  it("accepts answers within 300ms grace and rejects beyond grace", () => {
    expect(isWithinGraceWindow(timeLimitMs + ANSWER_GRACE_MS, timeLimitMs)).toBe(true);
    expect(isWithinGraceWindow(timeLimitMs + ANSWER_GRACE_MS + 1, timeLimitMs)).toBe(false);

    const inGrace = calculateAnswerScore({
      questionType: "mcq",
      correctOptions: [2],
      choice: [2],
      responseMs: timeLimitMs + ANSWER_GRACE_MS,
      timeLimitMs,
      currentStreak: 0,
    });
    expect(inGrace.accepted).toBe(true);
    expect(inGrace.basePoints).toBe(500);

    const tooLate = calculateAnswerScore({
      questionType: "mcq",
      correctOptions: [2],
      choice: [2],
      responseMs: timeLimitMs + ANSWER_GRACE_MS + 5,
      timeLimitMs,
      currentStreak: 3,
    });
    expect(tooLate).toMatchObject({
      accepted: false,
      late: true,
      isCorrect: false,
      basePoints: 0,
      streakBonus: 0,
      points: 0,
      nextStreak: 0,
    });
  });

  it("gives 0 points and resets streak on a wrong answer", () => {
    const res = calculateAnswerScore({
      questionType: "mcq",
      correctOptions: [0],
      choice: [3],
      responseMs: 1200,
      timeLimitMs,
      currentStreak: 4,
    });
    expect(res).toMatchObject({
      accepted: true,
      isCorrect: false,
      basePoints: 0,
      streakBonus: 0,
      points: 0,
      nextStreak: 0,
    });
  });

  it("caps streak bonus at 5 steps × 100 = 500 and uses pre-question streak", () => {
    const atStreak3 = calculateAnswerScore({
      questionType: "mcq",
      correctOptions: [0],
      choice: [0],
      responseMs: 0,
      timeLimitMs,
      currentStreak: 3,
    });
    expect(atStreak3.streakBonus).toBe(300);
    expect(atStreak3.points).toBe(1300);
    expect(atStreak3.nextStreak).toBe(4);

    const capped = calculateAnswerScore({
      questionType: "mcq",
      correctOptions: [0],
      choice: [0],
      responseMs: 0,
      timeLimitMs,
      currentStreak: 9,
    });
    expect(capped.streakBonus).toBe(500);
    expect(capped.points).toBe(1500);
    expect(capped.nextStreak).toBe(10);
  });

  it("handles multiple-select proportional scoring, wrong penalties and streak bonus", () => {
    // 2 of 3 correct picked, 0 wrong at 0ms -> base 1000 * 2/3 = 667
    const partial = calculateAnswerScore({
      questionType: "multi",
      correctOptions: [0, 1, 2],
      choice: [0, 1],
      responseMs: 0,
      timeLimitMs,
      currentStreak: 2,
    });
    expect(partial).toMatchObject({
      accepted: true,
      isCorrect: false,
      basePoints: 667,
      streakBonus: 0,
      points: 667,
      nextStreak: 0,
    });

    // 2 correct + 1 wrong -> (2 - 1) / 3 * 1000 = 333
    const penalized = calculateAnswerScore({
      questionType: "multi",
      correctOptions: [0, 1, 2],
      choice: [0, 1, 3],
      responseMs: 0,
      timeLimitMs,
      currentStreak: 0,
    });
    expect(penalized.basePoints).toBe(333);
    expect(penalized.isCorrect).toBe(false);

    // All wrong -> floored at 0
    const floored = calculateAnswerScore({
      questionType: "multi",
      correctOptions: [0, 1],
      choice: [2, 3],
      responseMs: 0,
      timeLimitMs,
      currentStreak: 0,
    });
    expect(floored.basePoints).toBe(0);
    expect(floored.points).toBe(0);

    // Exact match on multi gets streak bonus and increments streak
    const exact = calculateAnswerScore({
      questionType: "multi",
      correctOptions: [0, 2],
      choice: [0, 2],
      responseMs: 5000,
      timeLimitMs,
      currentStreak: 1,
    });
    expect(exact.isCorrect).toBe(true);
    expect(exact.basePoints).toBe(875);
    expect(exact.streakBonus).toBe(100);
    expect(exact.points).toBe(975);
    expect(exact.nextStreak).toBe(2);
  });

  it("computes true/false and image based questions identically to single-choice", () => {
    const tf = calculateAnswerScore({
      questionType: "tf",
      correctOptions: [1],
      choice: [1],
      responseMs: 20_000,
      timeLimitMs: 20_000,
      currentStreak: 0,
    });
    expect(tf.points).toBe(500);

    const img = calculateAnswerScore({
      questionType: "image",
      correctOptions: [2],
      choice: [0],
      responseMs: 500,
      timeLimitMs,
      currentStreak: 0,
    });
    expect(img.points).toBe(0);
  });

  it("clamps out-of-range response times in calculateTimeBasePoints", () => {
    expect(calculateTimeBasePoints(-500, 10_000)).toBe(1000);
    expect(calculateTimeBasePoints(999_999, 10_000)).toBe(500);
  });
});

describe("room codes and player names (§7.7)", () => {
  it("generates 6-digit codes and retries collisions", () => {
    const taken = new Set<string>(["100000"]);
    let calls = 0;
    const code = generateUniqueRoomCode(
      (c) => taken.has(c),
      () => {
        calls += 1;
        return calls === 1 ? 100000 : 445927;
      },
    );
    expect(code).toBe("445927");
    expect(code).toHaveLength(6);
    expect(formatRoomCode(code)).toBe("445 927");
  });

  it("throws if code space is exhausted", () => {
    expect(() =>
      generateUniqueRoomCode(
        () => true,
        () => 123456,
        5,
      ),
    ).toThrow(/unique/i);
  });

  it("formats and sanitizes names, resolves duplicates Sam -> Sam 2", () => {
    expect(formatRoomCode("445927")).toBe("445 927");
    expect(sanitizePlayerName("  Alice   Cooper \x00 ")).toBe("Alice Cooper");
    expect(sanitizePlayerName("   ")).toBe("Player");
    expect(sanitizePlayerName("fuckboy")).toBe("CheekyQuizzer");
    expect(resolveUniquePlayerName("Sam", ["Sam"])).toBe("Sam 2");
    expect(resolveUniquePlayerName("Sam", ["Sam", "sam 2"])).toBe("Sam 3");
  });
});
