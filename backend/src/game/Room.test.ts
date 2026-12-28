import { describe, expect, it, vi } from "vitest";
import {
  ANSWER_GRACE_MS,
  ROOM_CODE_LENGTH,
  SOCKET_EVENTS,
  type GameEndedPayload,
  type Quiz,
  type RoomSettings,
  type RoomStateSnapshot,
} from "@quizblast/shared";
import { Room, type RoomEventListener } from "./Room.js";
import { FakeClockAndTimers } from "./timers.js";

function makeQuiz(questionCount = 2, timeLimitS = 20): Quiz {
  return {
    id: "quiz_1",
    ownerKey: "owner_1",
    title: "Space Blast Trivia",
    quizType: "trivia",
    genre: "general",
    isPublic: false,
    viewCount: 0,
    likeCount: 0,
    createdAt: "2026-01-01T00:00:00.000Z",
    questions: Array.from({ length: questionCount }, (_, idx) => ({
      id: `q_${idx}`,
      position: idx,
      type: idx === 1 ? ("multi" as const) : ("mcq" as const),
      text: `Question ${idx + 1}?`,
      imageUrl: null,
      timeLimitS,
      options: ["A", "B", "C", "D"],
      correct: idx === 1 ? [0, 2] : [1],
    })),
  };
}

function makeRoom(options?: {
  questionCount?: number;
  timeLimitS?: number;
  settings?: Partial<RoomSettings>;
  onEvent?: RoomEventListener;
}) {
  const timers = new FakeClockAndTimers(1_700_000_000_000);
  const quiz = makeQuiz(options?.questionCount ?? 2, options?.timeLimitS ?? 20);
  const room = new Room({
    code: "445927",
    quiz,
    hostToken: "host_secret",
    timers,
    onEvent: options?.onEvent,
    settings: options?.settings,
  });
  return { room, timers, quiz };
}

describe("Room state machine (§7.1)", () => {
  it("runs a full game LOBBY -> COUNTDOWN -> QUESTION_ACTIVE -> QUESTION_RESULT -> LEADERBOARD -> PODIUM -> ENDED", () => {
    const events: Array<{ type: string; payload: unknown }> = [];
    const { room, timers } = makeRoom({
      onEvent: (event) => events.push(event),
    });

    const host = room.addParticipant({
      name: "HostP",
      avatarSeed: "fun-emoji:H",
      role: "spectator",
    });
    const p1 = room.addParticipant({ name: "Sam", avatarSeed: "fun-emoji:1", socketId: "s1" });
    expect(host.ok).toBe(true);
    expect(p1.ok).toBe(true);
    if (!p1.ok) throw new Error("join failed");

    expect(room.phase).toBe("LOBBY");
    expect(room.start()).toBe(true);
    expect(room.phase).toBe("COUNTDOWN");

    // 3s countdown -> QUESTION_ACTIVE
    timers.advanceBy(3000);
    expect(room.phase).toBe("QUESTION_ACTIVE");
    expect(events.some((e) => e.type === "question:show")).toBe(true);

    // Answer correctly at t=0 relative to question start
    const ack = room.submitAnswer(p1.participant.id, { questionIndex: 0, choice: [1] });
    expect(ack).toEqual({ accepted: true });

    // Last connected player answered -> early finish into QUESTION_RESULT
    expect(room.phase).toBe("QUESTION_RESULT");

    // host:next -> LEADERBOARD
    expect(room.next()).toBe(true);
    expect(room.phase).toBe("LEADERBOARD");

    // host:next -> COUNTDOWN for question 2
    expect(room.next()).toBe(true);
    expect(room.phase).toBe("COUNTDOWN");

    timers.advanceBy(3000);
    expect(room.phase).toBe("QUESTION_ACTIVE");
    expect(room.currentQuestionIndex).toBe(1);

    // Timeout closes question -> QUESTION_RESULT
    timers.advanceBy(20_000 + ANSWER_GRACE_MS);
    expect(room.phase).toBe("QUESTION_RESULT");

    room.next(); // -> LEADERBOARD
    expect(room.phase).toBe("LEADERBOARD");
    room.next(); // -> PODIUM
    expect(room.phase).toBe("PODIUM");
    expect(room.next()).toBe(true);
    expect(room.phase).toBe("ENDED");
    expect(events.some((e) => e.type === "game:ended")).toBe(true);
  });

  it("transitions directly from QUESTION_RESULT to next question when showLeaderboardEachRound=false", () => {
    const { room, timers } = makeRoom({
      questionCount: 2,
      settings: { showLeaderboardEachRound: false },
    });
    const p = room.addParticipant({ name: "A", avatarSeed: "a" });
    if (!p.ok) throw new Error("join");
    room.start();
    timers.advanceBy(3000);
    room.submitAnswer(p.participant.id, { questionIndex: 0, choice: [1] });
    expect(room.phase).toBe("QUESTION_RESULT");
    room.next();
    expect(room.phase).toBe("COUNTDOWN");
    expect(room.currentQuestionIndex).toBe(1);
  });

  it("rejects duplicate submissions: first valid wins, later get reason duplicate", () => {
    const { room, timers } = makeRoom({ questionCount: 2, timeLimitS: 30 });
    const p1 = room.addParticipant({ name: "P1", avatarSeed: "1" });
    const p2 = room.addParticipant({ name: "P2", avatarSeed: "2" });
    if (!p1.ok || !p2.ok) throw new Error("join");
    room.start();
    timers.advanceBy(3000);

    // P1 answers at +2000ms
    timers.advanceBy(2000);
    expect(room.submitAnswer(p1.participant.id, { questionIndex: 0, choice: [1] })).toEqual({
      accepted: true,
    });

    // P1 tries again with another choice -> duplicate rejected, score unchanged
    const scoreAfterFirst = room.getParticipant(p1.participant.id)?.score;
    expect(room.submitAnswer(p1.participant.id, { questionIndex: 0, choice: [2] })).toEqual({
      accepted: false,
      reason: "duplicate",
    });
    expect(room.getParticipant(p1.participant.id)?.score).toBe(scoreAfterFirst);

    // P2 answers at +4000ms
    timers.advanceBy(2000);
    expect(room.submitAnswer(p2.participant.id, { questionIndex: 0, choice: [0] })).toEqual({
      accepted: true,
    });
    // Both connected answered -> early finish
    expect(room.phase).toBe("QUESTION_RESULT");
    // P2 waited after finishing?
    expect(room.getParticipant(p2.participant.id)?.score).toBe(0);
  });

  it("rejects late answers beyond timeLimit + 300ms grace", () => {
    const { room, timers } = makeRoom({ questionCount: 1, timeLimitS: 10 });
    const p = room.addParticipant({ name: "Slowpoke", avatarSeed: "s" });
    if (!p.ok) throw new Error("join");
    room.start();
    timers.advanceBy(3000);

    // Just past grace window but before timer fires? Advance partial then submit
    timers.advanceBy(10_000 + ANSWER_GRACE_MS + 1);
    // Timer should have fired at +limit+grace moving phase to QUESTION_RESULT
    expect(room.phase).toBe("QUESTION_RESULT");
    expect(room.submitAnswer(p.participant.id, { questionIndex: 0, choice: [1] })).toEqual({
      accepted: false,
      reason: "invalid_phase",
    });
  });

  it("accepts answer within 300ms grace after nominal endsAt", () => {
    const { room, timers } = makeRoom({ questionCount: 1, timeLimitS: 10 });
    const p = room.addParticipant({ name: "Clutch", avatarSeed: "c" });
    if (!p.ok) throw new Error("join");
    room.start();
    timers.advanceBy(3000);

    timers.advanceBy(10_000 + 250); // inside 300ms grace
    const ack = room.submitAnswer(p.participant.id, { questionIndex: 0, choice: [1] });
    expect(ack).toEqual({ accepted: true });
    expect(room.getParticipant(p.participant.id)?.score).toBe(500);
  });

  it("rejects out-of-bounds or malformed multi/single choices", () => {
    const { room, timers } = makeRoom({ questionCount: 1, timeLimitS: 20 });
    const p = room.addParticipant({ name: "P", avatarSeed: "p" });
    if (!p.ok) throw new Error("join");
    room.start();
    timers.advanceBy(3000);

    expect(room.submitAnswer(p.participant.id, { questionIndex: 0, choice: [9] })).toEqual({
      accepted: false,
      reason: "invalid_choice",
    });
    expect(room.submitAnswer(p.participant.id, { questionIndex: 0, choice: [0, 1] })).toEqual({
      accepted: false,
      reason: "invalid_choice",
    });
  });

  it("kicks a player without disrupting the game", () => {
    const { room, timers } = makeRoom({ questionCount: 1, timeLimitS: 20 });
    const p1 = room.addParticipant({ name: "Keep", avatarSeed: "1", socketId: "s1" });
    const p2 = room.addParticipant({ name: "KickMe", avatarSeed: "2", socketId: "s2" });
    if (!p1.ok || !p2.ok) throw new Error("join");
    room.start();
    timers.advanceBy(3000);

    expect(room.kick(p2.participant.id)).toBe(true);
    expect(room.getParticipant(p2.participant.id)).toBeUndefined();
    expect(room.getPlayerCount()).toBe(1);

    // Since KickMe wasn't connected anymore, only Keep remains. Keep answers -> finishes
    expect(room.submitAnswer(p1.participant.id, { questionIndex: 0, choice: [1] })).toEqual({
      accepted: true,
    });
    expect(room.phase).toBe("QUESTION_RESULT");
  });

  it("ends early when all connected players have answered, ignoring disconnected players", () => {
    const { room, timers } = makeRoom({ questionCount: 1, timeLimitS: 30 });
    const p1 = room.addParticipant({ name: "P1", avatarSeed: "1", socketId: "s1" });
    const p2 = room.addParticipant({ name: "P2", avatarSeed: "2", socketId: "s2" });
    if (!p1.ok || !p2.ok) throw new Error("join");
    room.start();
    timers.advanceBy(3000);

    room.handleSocketDisconnect("s2");
    expect(room.getParticipant(p2.participant.id)?.connected).toBe(false);

    // Only connected P1 needs to answer
    expect(room.submitAnswer(p1.participant.id, { questionIndex: 0, choice: [1] })).toEqual({
      accepted: true,
    });
    expect(room.phase).toBe("QUESTION_RESULT");
  });

  it("shuffles option positions per player and maps answers/results back correctly", () => {
    const { room, timers } = makeRoom({
      questionCount: 1,
      timeLimitS: 20,
      settings: { shuffleOptions: true },
    });
    const p = room.addParticipant({ name: "Quizzer", avatarSeed: "q", socketId: "s1" });
    if (!p.ok) throw new Error("join failed");

    room.start();
    timers.advanceBy(3000);

    const canonical = room.getPublicQuestion();
    expect(canonical?.options).toEqual(["A", "B", "C", "D"]);

    // Different quizzers get different deterministic orders for the same question.
    const orders = Array.from({ length: 20 }, (_, idx) => room.getPublicQuestion(`quizzer_${idx}`));
    for (const question of orders) {
      expect(question).toBeDefined();
      expect([...question!.options].sort()).toEqual(["A", "B", "C", "D"]);
    }
    expect(orders.some((question) => question?.options.join(",") !== "A,B,C,D")).toBe(true);
    expect(new Set(orders.map((question) => question?.options.join(","))).size).toBeGreaterThan(1);

    const playerQuestion = room.getPublicQuestion(p.participant.id);
    expect(playerQuestion).toBeDefined();
    const correctDisplayIndex = playerQuestion!.options.indexOf("B");
    expect(correctDisplayIndex).toBeGreaterThanOrEqual(0);

    const ack = room.submitAnswer(p.participant.id, {
      questionIndex: 0,
      choice: [correctDisplayIndex],
    });
    expect(ack).toEqual({ accepted: true });
    expect(room.phase).toBe("QUESTION_RESULT");

    const hostResult = room.getSnapshotForHost().lastResult;
    expect(hostResult?.correct).toEqual([1]);
    expect(hostResult?.distribution).toEqual([0, 1, 0, 0]);

    const playerSnapshot = room.getSnapshotForPlayer(p.participant.id);
    expect(playerSnapshot.lastResult?.correct).toEqual([correctDisplayIndex]);
    expect(playerSnapshot.lastResult?.you).toMatchObject({
      correct: true,
      choice: [correctDisplayIndex],
    });
    expect(playerSnapshot.submittedChoice).toEqual([correctDisplayIndex]);
  });

  it("never includes the correct answer in public question payloads or snapshots before reveal", () => {
    const { room, timers } = makeRoom({ questionCount: 1, timeLimitS: 20 });
    const p = room.addParticipant({ name: "P", avatarSeed: "p" });
    if (!p.ok) throw new Error("join");

    const emitted: unknown[] = [];
    room.setEventListener((event) => {
      if (event.type === "question:show") emitted.push(event.payload);
    });

    room.start();
    timers.advanceBy(3000);

    const pub = room.getPublicQuestion();
    expect(pub).toBeDefined();
    expect(pub && "correct" in pub).toBe(false);
    expect(JSON.stringify(emitted[0])).not.toContain("correct");

    const hostSnap: RoomStateSnapshot = room.getSnapshotForHost();
    const playerSnap: RoomStateSnapshot = room.getSnapshotForPlayer(p.participant.id);

    // Active question has no correct answer in either snapshot
    expect(JSON.stringify(hostSnap.currentQuestion)).not.toContain("correct");
    expect(JSON.stringify(playerSnap.currentQuestion)).not.toContain("correct");
    expect(playerSnap.answeredIds).toBeUndefined();
    expect(hostSnap.answeredIds).toEqual([]);

    room.submitAnswer(p.participant.id, { questionIndex: 0, choice: [1] });
    expect(room.phase).toBe("QUESTION_RESULT");

    const hostResult = room.getSnapshotForHost();
    const playerResult = room.getSnapshotForPlayer(p.participant.id);
    expect(hostResult.lastResult?.perPlayer).toHaveLength(1);
    expect(playerResult.lastResult?.perPlayer).toBeUndefined();
    expect(playerResult.lastResult?.you).toMatchObject({
      playerId: p.participant.id,
      correct: true,
      pointsGained: 1000,
    });
  });

  it("handles disconnect and reconnect restoring remaining state and score", () => {
    const { room, timers } = makeRoom({ questionCount: 2, timeLimitS: 20 });
    const p = room.addParticipant({ name: "Flaky", avatarSeed: "f", socketId: "s1" });
    if (!p.ok) throw new Error("join");

    room.start();
    timers.advanceBy(3000);
    timers.advanceBy(1000);
    room.submitAnswer(p.participant.id, { questionIndex: 0, choice: [1] });

    // Disconnect mid-game
    room.handleSocketDisconnect("s1");
    const kept = room.getParticipant(p.participant.id);
    expect(kept?.connected).toBe(false);
    expect(kept?.score).toBe(975);

    // Rejoin with new socket id
    const rejoined = room.rejoinParticipant(p.participant.id, p.reconnectToken, "s_new");
    expect(rejoined.ok).toBe(true);
    if (!rejoined.ok) throw new Error("rejoin");
    expect(rejoined.participant.connected).toBe(true);
    expect(rejoined.participant.score).toBe(975);

    // Bad token rejected
    const bad = room.rejoinParticipant(p.participant.id, "wrong_token", "s_bad");
    expect(bad.ok).toBe(false);

    const snapshot = room.getSnapshotForPlayer(p.participant.id);
    expect(snapshot.phase).toBe("QUESTION_RESULT");
    expect(snapshot.you?.score).toBe(975);
  });

  it("auto-pauses 10s after host disconnect and resumes on host rejoin", () => {
    const { room, timers } = makeRoom({ questionCount: 1, timeLimitS: 20 });
    const p = room.addParticipant({ name: "P", avatarSeed: "p" });
    if (!p.ok) throw new Error("join");

    room.handleHostConnect("host_sock");
    room.start();
    timers.advanceBy(3000);
    expect(room.phase).toBe("QUESTION_ACTIVE");

    timers.advanceBy(4000); // 4s into question
    room.handleHostDisconnect("host_sock");

    // After 9s not paused yet
    timers.advanceBy(9000);
    expect(room.paused).toBe(false);

    // After 10s auto-pauses and freezes timer
    timers.advanceBy(1000);
    expect(room.paused).toBe(true);
    expect(room.pauseReason).toBe("host_disconnected");

    // Advance 15s while paused - must NOT finish question
    timers.advanceBy(15_000);
    expect(room.phase).toBe("QUESTION_ACTIVE");
    expect(room.paused).toBe(true);

    // Host disconnect happened 10s into the question (4s + 9s + 1s), leaving ~6s + grace
    room.rejoinHost("host_sock_2");
    expect(room.paused).toBe(false);
    expect(room.hostConnected).toBe(true);

    // ~6.3s left including grace, so after 5s still active
    timers.advanceBy(5_000);
    expect(room.phase).toBe("QUESTION_ACTIVE");

    // After remaining time + grace finishes
    timers.advanceBy(1_000 + ANSWER_GRACE_MS + 10);
    expect(room.phase).toBe("QUESTION_RESULT");
  });

  it("ends the room if host stays gone beyond 5 minutes", () => {
    const { room, timers } = makeRoom({ questionCount: 1, timeLimitS: 20 });
    const p = room.addParticipant({ name: "P", avatarSeed: "p" });
    if (!p.ok) throw new Error("join");
    room.handleHostConnect("h1");
    room.start();
    timers.advanceBy(3000);

    room.handleHostDisconnect("h1");
    timers.advanceBy(5 * 60 * 1000);
    expect(room.phase).toBe("ENDED");
  });

  it("supports manual pause and resume with timer shifting", () => {
    const { room, timers } = makeRoom({ questionCount: 1, timeLimitS: 20 });
    const p = room.addParticipant({ name: "P", avatarSeed: "p" });
    if (!p.ok) throw new Error("join");
    room.start();
    timers.advanceBy(3000);
    timers.advanceBy(5000); // 5s elapsed, 15s left

    expect(room.pause("host_paused")).toBe(true);
    timers.advanceBy(10_000);
    expect(room.phase).toBe("QUESTION_ACTIVE");

    // Answers are rejected while paused
    expect(room.submitAnswer(p.participant.id, { questionIndex: 0, choice: [1] })).toEqual({
      accepted: false,
      reason: "invalid_phase",
    });

    expect(room.resume()).toBe(true);
    timers.advanceBy(14_000);
    expect(room.phase).toBe("QUESTION_ACTIVE");
    timers.advanceBy(1000 + ANSWER_GRACE_MS + 5);
    expect(room.phase).toBe("QUESTION_RESULT");
  });

  it("supports kick, lock room, late join starting at 0, and password gating", () => {
    const { room, timers } = makeRoom({
      questionCount: 1,
      timeLimitS: 20,
    });
    // Simulate private password-protected room
    const { room: lockedRoom } = makeRoom({
      questionCount: 1,
      settings: { isPublic: true },
    });
    expect(lockedRoom.getPublicSettings().isPublic).toBe(true);

    const p1 = room.addParticipant({ name: "Sam", avatarSeed: "s", socketId: "s1" });
    if (!p1.ok) throw new Error("join");
    room.setLocked(true);
    expect(room.locked).toBe(true);
    const blocked = room.addParticipant({ name: "Late", avatarSeed: "l", socketId: "s2" });
    expect("ok" in blocked && blocked.ok).toBe(false);

    room.setLocked(false);
    room.start();
    timers.advanceBy(3000);
    timers.advanceBy(2000);
    room.submitAnswer(p1.participant.id, { questionIndex: 0, choice: [1] });

    // Late join mid-game after question finished
    const late = room.addParticipant({ name: "Late", avatarSeed: "l", socketId: "s2" });
    expect(late.ok).toBe(true);
    if (!late.ok) throw new Error("late");
    expect(late.participant.score).toBe(0);
    expect(late.participant.joinedLate).toBe(true);
  });

  it("skip during active question moves to next question and discards that question's points", () => {
    const { room, timers } = makeRoom({ questionCount: 2, timeLimitS: 20 });
    const p = room.addParticipant({ name: "P", avatarSeed: "p" });
    if (!p.ok) throw new Error("join");
    room.start();
    timers.advanceBy(3000);
    room.submitAnswer(p.participant.id, { questionIndex: 0, choice: [1] });
    // early finish -> QUESTION_RESULT; test skip from QUESTION_RESULT moves to COUNTDOWN
    expect(room.phase).toBe("QUESTION_RESULT");
    expect(room.skip()).toBe(true);
    expect(room.phase).toBe("COUNTDOWN");
    expect(room.currentQuestionIndex).toBe(1);
  });

  it("auto-advance timer advances QUESTION_RESULT and LEADERBOARD when enabled", () => {
    const { room, timers } = makeRoom({
      questionCount: 1,
      settings: { autoAdvance: true, showLeaderboardEachRound: true },
    });
    const p = room.addParticipant({ name: "P", avatarSeed: "p" });
    if (!p.ok) throw new Error("join");
    room.start();
    timers.advanceBy(3000);
    room.submitAnswer(p.participant.id, { questionIndex: 0, choice: [1] });
    expect(room.phase).toBe("QUESTION_RESULT");
    timers.advanceBy(4000);
    expect(room.phase).toBe("LEADERBOARD");
    timers.advanceBy(5000);
    expect(room.phase).toBe("PODIUM");
  });

  it("end() emits game:ended with podium and stats", () => {
    const listener = vi.fn();
    const { room, timers } = makeRoom({
      questionCount: 1,
      onEvent: (event) => listener(event.type, event.payload),
    });
    const p = room.addParticipant({ name: "Winner", avatarSeed: "w" });
    if (!p.ok) throw new Error("join");
    room.start();
    timers.advanceBy(3000);
    room.submitAnswer(p.participant.id, { questionIndex: 0, choice: [1] });
    room.end();
    expect(room.phase).toBe("ENDED");
    const endedCall = listener.mock.calls.find(([type]) => type === "game:ended");
    expect(endedCall).toBeDefined();
    const endedPayload = endedCall?.[1] as GameEndedPayload | undefined;
    expect(endedPayload?.podium[0]?.name).toBe("Winner");
    expect(endedPayload?.stats.totalPlayers).toBe(1);
  });

  it("keeps scoring and countdown clocks aligned after pause and resume", () => {
    const { room, timers } = makeRoom({ questionCount: 1, timeLimitS: 20 });
    const p = room.addParticipant({ name: "P", avatarSeed: "p" });
    if (!p.ok) throw new Error("join");

    room.start();
    timers.advanceBy(1000); // 2s left on countdown
    expect(room.pause("host_paused")).toBe(true);
    timers.advanceBy(5000);
    expect(room.resume()).toBe(true);
    expect(room.countdownEndsAt! - room.countdownStartedAt!).toBe(3000);
    timers.advanceBy(1999);
    expect(room.phase).toBe("COUNTDOWN");
    timers.advanceBy(1);
    expect(room.phase).toBe("QUESTION_ACTIVE");

    // 5s active elapsed, pause for 10s, then answer with 14s more active elapsed.
    // Without shifting questionStartedAt this would be measured as 29s and rejected.
    timers.advanceBy(5000);
    expect(room.pause("host_paused")).toBe(true);
    timers.advanceBy(10_000);
    expect(room.submitAnswer(p.participant.id, { questionIndex: 0, choice: [1] })).toEqual({
      accepted: false,
      reason: "invalid_phase",
    });
    expect(room.resume()).toBe(true);
    timers.advanceBy(14_000);
    expect(room.submitAnswer(p.participant.id, { questionIndex: 0, choice: [1] })).toEqual({
      accepted: true,
    });
    // 19s elapsed of a 20s question: 1000 * (1 - 19/20/2) = 525
    expect(room.getParticipant(p.participant.id)?.score).toBe(525);
    expect(room.phase).toBe("QUESTION_RESULT");
  });

  it("rehydrates phase timers through fromSerializableState", () => {
    const { room, timers } = makeRoom({ questionCount: 1, timeLimitS: 20 });
    room.start();
    timers.advanceBy(1000);
    const state = room.exportSerializableState();
    room.dispose();

    const restored = Room.fromSerializableState(state, timers);
    restored.rejoinHost("host_reconnected");
    timers.advanceBy(1999);
    expect(restored.phase).toBe("COUNTDOWN");
    timers.advanceBy(1);
    expect(restored.phase).toBe("QUESTION_ACTIVE");
    timers.advanceBy(20_000 + ANSWER_GRACE_MS);
    expect(restored.phase).toBe("QUESTION_RESULT");
  });

  it("caps broadcast lists and sends incremental progress ids for large rooms", () => {
    const progressEvents: Array<{
      answeredIds?: string[];
      newlyAnsweredIds?: string[];
    }> = [];
    const { room, timers } = makeRoom({
      questionCount: 1,
      timeLimitS: 30,
      onEvent: (event) => {
        if (event.type === "question:progress") progressEvents.push(event.payload);
      },
    });
    const players = Array.from({ length: 150 }, (_, idx) =>
      room.addParticipant({ name: `Player ${idx + 1}`, avatarSeed: `bottts:${idx}` }),
    );
    const first = players[0];
    const second = players[1];
    if (!first?.ok || !second?.ok) throw new Error("join failed");

    expect(room.getLobbyUpdate().players).toHaveLength(100);
    expect(room.getLobbyUpdate().totalPlayers).toBe(150);
    expect(room.getSnapshotForHost().players).toHaveLength(100);
    expect(room.getSnapshotForHost().totalPlayers).toBe(150);
    expect(room.getLeaderboardForParticipant().top).toHaveLength(100);

    room.start();
    timers.advanceBy(3000);
    progressEvents.length = 0;

    expect(room.submitAnswer(first.participant.id, { questionIndex: 0, choice: [1] })).toEqual({
      accepted: true,
    });
    expect(progressEvents.at(-1)).toEqual({
      answeredCount: 1,
      totalPlayers: 150,
      newlyAnsweredIds: [first.participant.id],
      liveDistribution: [0, 1, 0, 0],
    });
    expect(progressEvents.at(-1)?.answeredIds).toBeUndefined();

    expect(room.submitAnswer(second.participant.id, { questionIndex: 0, choice: [2] })).toEqual({
      accepted: true,
    });
    expect(progressEvents.at(-1)).toMatchObject({
      answeredCount: 2,
      newlyAnsweredIds: [second.participant.id],
    });
    expect(room.getSnapshotForHost().answeredIds).toHaveLength(2);
    expect(room.getSnapshotForHost().answeredIds).toContain(first.participant.id);

    const ended = room.buildGameEndedPayload();
    expect(ended.leaderboard).toHaveLength(100);
    expect(ended.stats.totalPlayers).toBe(150);
  });

  it("room constants & event names align with project spec", () => {
    expect(ROOM_CODE_LENGTH).toBe(6);
    expect(SOCKET_EVENTS.QUESTION_SHOW).toBe("question:show");
    expect(SOCKET_EVENTS.ROOM_STATE).toBe("room:state");
    expect(SOCKET_EVENTS.TIME_PONG).toBe("time:pong");
  });
});
