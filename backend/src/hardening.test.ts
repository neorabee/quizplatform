import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { io, type Socket } from "socket.io-client";
import {
  SOCKET_EVENTS,
  type AnswerAckPayload,
  type GameCountdownPayload,
  type GameEndedPayload,
  type QuestionResultPayload,
  type QuestionShowPayload,
  type Quiz,
  type RoomCreateAck,
  type RoomJoinAck,
  type RoomStateSnapshot,
} from "@quizblast/shared";
import { buildServer } from "./index.js";
import { Room } from "./game/Room.js";
import { FakeClockAndTimers } from "./game/timers.js";
import { MemoryQuizStore } from "./store/MemoryQuizStore.js";
import { MemoryStore } from "./store/MemoryStore.js";

function makeSimpleQuiz(): Quiz {
  return {
    id: "quiz_gc",
    ownerKey: "owner_gc",
    title: "GC Room Quiz",
    quizType: "trivia",
    genre: "general",
    isPublic: false,
    viewCount: 0,
    likeCount: 0,
    createdAt: "2026-01-01T00:00:00.000Z",
    questions: [
      {
        id: "q0",
        position: 0,
        type: "mcq",
        text: "Ready?",
        imageUrl: null,
        timeLimitS: 20,
        options: ["A", "B", "C", "D"],
        correct: [1],
      },
    ],
  };
}

describe("MemoryStore GC & Room disposal (§7.6)", () => {
  it("collects ended rooms after ended TTL and idle empty hostless rooms after idle TTL, leaving active rooms", async () => {
    const timers = new FakeClockAndTimers(1_700_000_000_000);
    const store = new MemoryStore({
      endedTtlMs: 15 * 60 * 1000,
      idleEmptyTtlMs: 30 * 60 * 1000,
    });

    const endedRoom = new Room({
      code: "111111",
      quiz: makeSimpleQuiz(),
      hostToken: "h1",
      timers,
    });
    endedRoom.end();

    const idleEmptyRoom = new Room({
      code: "222222",
      quiz: makeSimpleQuiz(),
      hostToken: "h2",
      timers,
    });
    idleEmptyRoom.hostConnected = false;
    idleEmptyRoom.lastActivityAt = timers.now();

    const activeRoom = new Room({
      code: "333333",
      quiz: makeSimpleQuiz(),
      hostToken: "h3",
      timers,
    });

    await store.set("111111", endedRoom);
    await store.set("222222", idleEmptyRoom);
    await store.set("333333", activeRoom);

    expect(await store.gc(timers.now())).toEqual([]);

    // 16 minutes later: ended room expires, idle room isn't old enough yet, active room stays
    timers.advanceBy(16 * 60 * 1000);
    expect(await store.gc(timers.now())).toEqual(["111111"]);
    expect(await store.has("111111")).toBe(false);
    expect(await store.has("222222")).toBe(true);
    expect(await store.has("333333")).toBe(true);

    // Total 31 minutes: idle empty hostless room expires too
    timers.advanceBy(15 * 60 * 1000);
    expect(await store.gc(timers.now())).toEqual(["222222"]);
    expect(await store.has("222222")).toBe(false);
    expect(await store.has("333333")).toBe(true);
  });

  it("dispose cancels pending host auto-pause / abandon timers", () => {
    const timers = new FakeClockAndTimers(1_700_000_000_000);
    const room = new Room({
      code: "444444",
      quiz: makeSimpleQuiz(),
      hostToken: "h4",
      timers,
    });
    room.addParticipant({ name: "P", avatarSeed: "p", socketId: "s1" });
    room.handleHostDisconnect("host_sock");
    room.dispose();

    // Advance 10 minutes: without dispose the 10s pause and 5min abandon timers would have fired
    timers.advanceBy(10 * 60 * 1000);
    expect(room.phase).toBe("LOBBY");
    expect(room.paused).toBe(false);
  });
});

async function startTestServer() {
  const quizStore = new MemoryQuizStore();
  const roomStore = new MemoryStore();
  const { app } = await buildServer({
    quizStore,
    roomStore,
    logger: false,
    gcIntervalMs: 0,
  });
  await app.listen({ port: 0, host: "127.0.0.1" });
  const addr = app.server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${addr.port}`,
    app,
    quizStore,
    roomStore,
  };
}

function connectClient(url: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const socket = io(url, { transports: ["websocket"], reconnection: false, timeout: 5000 });
    const timer = setTimeout(() => reject(new Error("connect timeout")), 5000);
    socket.once("connect", () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.once("connect_error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

function emitAck<T>(socket: Socket, event: string, payload: unknown, timeoutMs = 5000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`ack timeout: ${event}`)), timeoutMs);
    socket.emit(event, payload, (res: T) => {
      clearTimeout(timer);
      resolve(res);
    });
  });
}

function waitForEvent<T>(socket: Socket, event: string, timeoutMs = 5000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`event timeout: ${event}`)), timeoutMs);
    socket.once(event, (payload: T) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

async function createDemoQuiz(
  quizStore: MemoryQuizStore,
  questionCount = 1,
  timeLimitS = 20,
): Promise<Quiz> {
  return quizStore.create({
    ownerKey: "owner_hardening",
    title: "Hardening Quiz",
    quizType: "trivia",
    genre: "general",
    isPublic: false,
    questions: Array.from({ length: questionCount }, (_, idx) => ({
      type: "mcq" as const,
      text: `Question ${idx + 1}?`,
      timeLimitS,
      options: ["A", "B", "C", "D"],
      correct: [1],
    })),
  });
}

describe("Socket hardening: validation fuzz, rate limits, late join & edge errors", () => {
  let server: Awaited<ReturnType<typeof startTestServer>>;
  const sockets: Socket[] = [];

  beforeAll(async () => {
    server = await startTestServer();
  });

  afterAll(async () => {
    for (const s of sockets) s.disconnect();
    await server.app.close();
  });

  async function newClient(): Promise<Socket> {
    const s = await connectClient(server.url);
    sockets.push(s);
    return s;
  }

  it("survives malformed & unknown payloads without crashing (Zod validation fuzz)", async () => {
    const socket = await newClient();

    const weirdPayloads: unknown[] = [
      null,
      undefined,
      42,
      "nope",
      [],
      { foo: "bar" },
      { code: "abc", quizId: 123, name: [], choice: "x", locked: "yes" },
      { questionIndex: -5, choice: [9, 99] },
      { t0: "not-a-number" },
    ];

    const events = [
      SOCKET_EVENTS.ROOM_CREATE,
      SOCKET_EVENTS.ROOM_CHECK,
      SOCKET_EVENTS.ROOM_JOIN,
      SOCKET_EVENTS.ROOM_REJOIN,
      SOCKET_EVENTS.HOST_START,
      SOCKET_EVENTS.HOST_NEXT,
      SOCKET_EVENTS.HOST_SKIP,
      SOCKET_EVENTS.HOST_PAUSE,
      SOCKET_EVENTS.HOST_RESUME,
      SOCKET_EVENTS.HOST_END,
      SOCKET_EVENTS.HOST_KICK,
      SOCKET_EVENTS.HOST_LOCK,
      SOCKET_EVENTS.HOST_SETTINGS,
      SOCKET_EVENTS.ANSWER_SUBMIT,
      SOCKET_EVENTS.TIME_PING,
    ];

    // 15 events × 3 payloads = 45 emits, safely under the 60-token rate bucket
    for (let round = 0; round < 3; round++) {
      events.forEach((event, idx) => {
        const payload = weirdPayloads[(round + idx) % weirdPayloads.length];
        socket.emit(event, payload);
      });
    }
    socket.emit("totally:unknown:event", { any: ["thing"] });

    await new Promise((r) => setTimeout(r, 180));
    expect(socket.connected).toBe(true);

    const pongPromise = waitForEvent<{ t0: number; serverNow: number }>(
      socket,
      SOCKET_EVENTS.TIME_PONG,
    );
    socket.emit(SOCKET_EVENTS.TIME_PING, { t0: 12345 });
    const pong = await pongPromise;
    expect(pong.t0).toBe(12345);
    expect(typeof pong.serverNow).toBe("number");
  });

  it("rate-limits abusive sockets per socket without affecting other clients", async () => {
    const abusive = await newClient();
    const errors: Array<{ code: string }> = [];
    abusive.on(SOCKET_EVENTS.ERROR, (payload: { code: string }) => {
      if (payload && typeof payload.code === "string") errors.push(payload);
    });

    for (let i = 0; i < 90; i++) {
      abusive.emit(SOCKET_EVENTS.HOST_START);
    }

    const start = Date.now();
    while (!errors.some((e) => e.code === "rate_limited") && Date.now() - start < 2500) {
      await new Promise((r) => setTimeout(r, 25));
    }
    expect(errors.some((e) => e.code === "rate_limited")).toBe(true);

    // Fresh socket gets its own bucket and is not blocked
    const fresh = await newClient();
    const pongPromise = waitForEvent<{ t0: number }>(fresh, SOCKET_EVENTS.TIME_PONG);
    fresh.emit(SOCKET_EVENTS.TIME_PING, { t0: 777 });
    expect((await pongPromise).t0).toBe(777);
  });

  it("handles late join mid-game starting at 0, room not found, and ended rooms", async () => {
    const quiz = await createDemoQuiz(server.quizStore, 1, 20);
    const host = await newClient();
    const early = await newClient();

    const createAck = await emitAck<RoomCreateAck>(host, SOCKET_EVENTS.ROOM_CREATE, {
      quizId: quiz.id,
      ownerKey: "owner_hardening",
      settings: { autoAdvance: false, showLeaderboardEachRound: false },
    });
    if (!createAck.ok) throw new Error("create failed");
    const code = createAck.code;

    const earlyJoin = await emitAck<RoomJoinAck>(early, SOCKET_EVENTS.ROOM_JOIN, {
      code,
      name: "Early Bird",
      avatarSeed: "fun-emoji:Early",
      role: "player",
    });
    if (!earlyJoin.ok) throw new Error("early join failed");

    const countdownPromise = waitForEvent<GameCountdownPayload>(host, SOCKET_EVENTS.GAME_COUNTDOWN);
    host.emit(SOCKET_EVENTS.HOST_START);
    await countdownPromise;

    const questionPromise = waitForEvent<QuestionShowPayload>(early, SOCKET_EVENTS.QUESTION_SHOW);
    host.emit(SOCKET_EVENTS.HOST_NEXT);
    await questionPromise;

    // Late player joins while question is active
    const late = await newClient();
    const lateStatePromise = waitForEvent<RoomStateSnapshot>(late, SOCKET_EVENTS.ROOM_STATE);
    const lateJoin = await emitAck<RoomJoinAck>(late, SOCKET_EVENTS.ROOM_JOIN, {
      code,
      name: "Latecomer",
      avatarSeed: "bottts:Late",
      role: "player",
    });
    expect(lateJoin.ok).toBe(true);
    if (!lateJoin.ok) throw new Error("late join failed");

    const lateSnap = await lateStatePromise;
    expect(lateSnap.phase).toBe("QUESTION_ACTIVE");
    expect(lateSnap.you?.score).toBe(0);
    expect(lateSnap.currentQuestion).toBeDefined();
    expect(lateSnap.hasAnswered).toBe(false);
    const lateQuestion = lateSnap.currentQuestion!;

    // Latecomer can answer the active question and gain points from a 0 base
    const hostResultPromise = waitForEvent<QuestionResultPayload>(
      host,
      SOCKET_EVENTS.QUESTION_RESULT,
    );
    const lateAckPromise = waitForEvent<AnswerAckPayload>(late, SOCKET_EVENTS.ANSWER_ACK);
    const earlyAckPromise = waitForEvent<AnswerAckPayload>(early, SOCKET_EVENTS.ANSWER_ACK);

    late.emit(SOCKET_EVENTS.ANSWER_SUBMIT, { questionIndex: lateQuestion.index, choice: [1] });
    expect(await lateAckPromise).toEqual({ accepted: true });

    early.emit(SOCKET_EVENTS.ANSWER_SUBMIT, { questionIndex: lateQuestion.index, choice: [0] });
    expect(await earlyAckPromise).toEqual({ accepted: true });

    const result = await hostResultPromise;
    const lateRow = result.perPlayer?.find((row) => row.playerId === lateJoin.playerId);
    expect(lateRow?.correct).toBe(true);
    expect(lateRow?.pointsGained).toBeGreaterThan(0);

    // Missing room gives a friendly room_not_found error
    const lost = await newClient();
    const missingAck = await emitAck<RoomJoinAck>(lost, SOCKET_EVENTS.ROOM_JOIN, {
      code: "999999",
      name: "Ghost",
      avatarSeed: "bottts:Ghost",
      role: "player",
    });
    expect(missingAck.ok).toBe(false);
    if (!missingAck.ok) expect(missingAck.error.code).toBe("room_not_found");

    // Ended room rejects new joins
    const endedPromise = waitForEvent<GameEndedPayload>(early, SOCKET_EVENTS.GAME_ENDED);
    host.emit(SOCKET_EVENTS.HOST_END);
    await endedPromise;

    const endedJoin = await emitAck<RoomJoinAck>(lost, SOCKET_EVENTS.ROOM_JOIN, {
      code,
      name: "TooLate",
      avatarSeed: "bottts:TooLate",
      role: "player",
    });
    expect(endedJoin.ok).toBe(false);
    if (!endedJoin.ok) expect(endedJoin.error.code).toBe("room_ended");
  });
});
