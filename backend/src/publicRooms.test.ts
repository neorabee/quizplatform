import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { io, type Socket } from "socket.io-client";
import {
  SOCKET_EVENTS,
  type AnswerAckPayload,
  type GameCountdownPayload,
  type LobbyUpdatePayload,
  type QuestionProgressPayload,
  type QuestionShowPayload,
  type Quiz,
  type RoomCreateAck,
  type RoomJoinAck,
  type RoomStateSnapshot,
} from "@quizblast/shared";
import { buildServer } from "./index.js";
import { MemoryQuizStore } from "./store/MemoryQuizStore.js";
import { MemoryStore } from "./store/MemoryStore.js";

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
  return { url: `http://127.0.0.1:${addr.port}`, app, quizStore, roomStore };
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

function waitForLobbyUpdate(
  socket: Socket,
  predicate: (payload: LobbyUpdatePayload) => boolean,
  timeoutMs = 5000,
): Promise<LobbyUpdatePayload> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(SOCKET_EVENTS.LOBBY_UPDATE, onUpdate);
      reject(new Error("lobby:update timeout"));
    }, timeoutMs);
    const onUpdate = (payload: LobbyUpdatePayload) => {
      if (!predicate(payload)) return;
      clearTimeout(timer);
      socket.off(SOCKET_EVENTS.LOBBY_UPDATE, onUpdate);
      resolve(payload);
    };
    socket.on(SOCKET_EVENTS.LOBBY_UPDATE, onUpdate);
  });
}

async function createQuiz(quizStore: MemoryQuizStore): Promise<Quiz> {
  return quizStore.create({
    ownerKey: "owner_phase10",
    title: "Phase 10 Quiz",
    quizType: "trivia",
    genre: "general",
    isPublic: false,
    questions: [
      {
        type: "mcq",
        text: "Which option is right?",
        timeLimitS: 20,
        options: ["A", "B", "C", "D"],
        correct: [1],
      },
    ],
  });
}

describe("Phase 10 - password hashing, public rooms, host settings", () => {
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

  it("hashes passwords, gates joins, lists public rooms, and updates settings live", async () => {
    const quiz = await createQuiz(server.quizStore);
    const host = await newClient();

    const createAck = await emitAck<RoomCreateAck>(host, SOCKET_EVENTS.ROOM_CREATE, {
      quizId: quiz.id,
      ownerKey: "owner_phase10",
      settings: { isPublic: true, password: "pickle", autoAdvance: false },
    });
    if (!createAck.ok) throw new Error("create failed");
    const code = createAck.code;

    // Password is hashed, never stored in plaintext or on settings
    const room = await server.roomStore.get(code);
    expect(room).toBeDefined();
    const hash = room?.getPasswordHash();
    expect(hash).toMatch(/^\$2[aby]\$/);
    expect(hash).not.toContain("pickle");
    expect(room?.getSettings()).not.toHaveProperty("password");
    expect(room?.getPublicSettings().hasPassword).toBe(true);

    // Public listing shows the room with hasPassword true
    const publicRes1 = await server.app.inject({ method: "GET", url: "/rooms/public" });
    expect(publicRes1.statusCode).toBe(200);
    const listed1 = (publicRes1.json() as { rooms: Array<{ code: string; hasPassword: boolean }> })
      .rooms;
    expect(listed1.some((r) => r.code === code && r.hasPassword)).toBe(true);

    // Join gating
    const p1 = await newClient();
    const missingPw = await emitAck<RoomJoinAck>(p1, SOCKET_EVENTS.ROOM_JOIN, {
      code,
      name: "NoPass",
      avatarSeed: "fun-emoji:1",
      role: "player",
    });
    expect(missingPw.ok).toBe(false);
    if (!missingPw.ok) expect(missingPw.error.code).toBe("password_required");

    const wrongPw = await emitAck<RoomJoinAck>(p1, SOCKET_EVENTS.ROOM_JOIN, {
      code,
      name: "WrongPass",
      avatarSeed: "fun-emoji:1",
      role: "player",
      password: "wrong",
    });
    expect(wrongPw.ok).toBe(false);
    if (!wrongPw.ok) expect(wrongPw.error.code).toBe("invalid_password");

    const okJoin = await emitAck<RoomJoinAck>(p1, SOCKET_EVENTS.ROOM_JOIN, {
      code,
      name: "PickleFan",
      avatarSeed: "fun-emoji:1",
      role: "player",
      password: "pickle",
    });
    expect(okJoin.ok).toBe(true);

    // Setting a new password re-hashes and gates old secret
    const newPwUpdate = waitForLobbyUpdate(host, (p) => p.settings.hasPassword);
    host.emit(SOCKET_EVENTS.HOST_SETTINGS, { password: "new-secret" });
    await newPwUpdate;
    const newHash = room?.getPasswordHash();
    expect(newHash).toMatch(/^\$2[aby]\$/);
    expect(newHash).not.toBe(hash);

    const p2 = await newClient();
    const oldPw = await emitAck<RoomJoinAck>(p2, SOCKET_EVENTS.ROOM_JOIN, {
      code,
      name: "OldPass",
      avatarSeed: "fun-emoji:2",
      role: "player",
      password: "pickle",
    });
    expect(oldPw.ok).toBe(false);

    // Clearing password reopens the door
    const clearPwUpdate = waitForLobbyUpdate(host, (p) => !p.settings.hasPassword);
    host.emit(SOCKET_EVENTS.HOST_SETTINGS, { password: null });
    await clearPwUpdate;
    expect(await room?.hasPassword()).toBe(false);
    const openJoin = await emitAck<RoomJoinAck>(p2, SOCKET_EVENTS.ROOM_JOIN, {
      code,
      name: "OpenDoor",
      avatarSeed: "fun-emoji:2",
      role: "player",
    });
    expect(openJoin.ok).toBe(true);

    // Toggling private hides it from /rooms/public
    const privateUpdate = waitForLobbyUpdate(host, (p) => !p.settings.isPublic);
    host.emit(SOCKET_EVENTS.HOST_SETTINGS, { isPublic: false });
    await privateUpdate;
    const publicRes2 = await server.app.inject({ method: "GET", url: "/rooms/public" });
    const listed2 = (publicRes2.json() as { rooms: Array<{ code: string }> }).rooms;
    expect(listed2.some((r) => r.code === code)).toBe(false);

    const publicUpdate = waitForLobbyUpdate(host, (p) => p.settings.isPublic);
    host.emit(SOCKET_EVENTS.HOST_SETTINGS, { isPublic: true });
    await publicUpdate;
    const publicRes3 = await server.app.inject({ method: "GET", url: "/rooms/public" });
    const listed3 = (publicRes3.json() as { rooms: Array<{ code: string }> }).rooms;
    expect(listed3.some((r) => r.code === code)).toBe(true);
  });
});

describe("Phase 10 - spectator mode", () => {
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

  it("counts spectators separately, sends live distribution & question, and blocks answering", async () => {
    const quiz = await createQuiz(server.quizStore);
    const host = await newClient();
    const player = await newClient();
    const spectator = await newClient();

    const createAck = await emitAck<RoomCreateAck>(host, SOCKET_EVENTS.ROOM_CREATE, {
      quizId: quiz.id,
      ownerKey: "owner_phase10",
      settings: { isPublic: true, autoAdvance: false, showLeaderboardEachRound: true },
    });
    if (!createAck.ok) throw new Error("create failed");
    const code = createAck.code;

    const hostLobbyWithSpectator = waitForLobbyUpdate(
      host,
      (payload) => payload.spectatorCount === 1 && payload.players.length === 1,
    );

    const playerJoin = await emitAck<RoomJoinAck>(player, SOCKET_EVENTS.ROOM_JOIN, {
      code,
      name: "Player One",
      avatarSeed: "fun-emoji:P1",
      role: "player",
    });
    if (!playerJoin.ok) throw new Error("player join failed");

    const spectatorStatePromise = waitForEvent<RoomStateSnapshot>(
      spectator,
      SOCKET_EVENTS.ROOM_STATE,
    );
    const spectatorJoin = await emitAck<RoomJoinAck>(spectator, SOCKET_EVENTS.ROOM_JOIN, {
      code,
      name: "Couch Potato",
      avatarSeed: "thumbs:Couch",
      role: "spectator",
    });
    expect(spectatorJoin.ok).toBe(true);
    if (!spectatorJoin.ok) throw new Error("spectator join failed");
    expect(spectatorJoin.role).toBe("spectator");

    const spectatorState = await spectatorStatePromise;
    expect(spectatorState.role).toBe("spectator");
    expect(spectatorState.spectatorCount).toBe(1);
    expect(spectatorState.players).toHaveLength(1);

    const lobbyUpdate = await hostLobbyWithSpectator;
    expect(lobbyUpdate.spectatorCount).toBe(1);

    // Public listing shows separate player & spectator counters
    const browseRes = await server.app.inject({ method: "GET", url: "/rooms/public" });
    const listing = (
      browseRes.json() as {
        rooms: Array<{ code: string; playerCount: number; spectatorCount: number }>;
      }
    ).rooms.find((r) => r.code === code);
    expect(listing).toMatchObject({ playerCount: 1, spectatorCount: 1 });

    // Start game into active question
    const countdownPromise = waitForEvent<GameCountdownPayload>(host, SOCKET_EVENTS.GAME_COUNTDOWN);
    const spectatorQuestionPromise = waitForEvent<QuestionShowPayload>(
      spectator,
      SOCKET_EVENTS.QUESTION_SHOW,
    );
    host.emit(SOCKET_EVENTS.HOST_START);
    await countdownPromise;
    host.emit(SOCKET_EVENTS.HOST_NEXT);
    const spectatorQuestion = await spectatorQuestionPromise;
    expect(spectatorQuestion.index).toBe(0);
    expect("correct" in spectatorQuestion).toBe(false);

    // Spectator cannot submit an answer
    const specAckPromise = waitForEvent<AnswerAckPayload>(spectator, SOCKET_EVENTS.ANSWER_ACK);
    spectator.emit(SOCKET_EVENTS.ANSWER_SUBMIT, { questionIndex: 0, choice: [1] });
    expect(await specAckPromise).toEqual({ accepted: false, reason: "spectator" });

    // Player answers; spectator receives progress with liveDistribution, player does not
    const specProgressPromise = waitForEvent<QuestionProgressPayload>(
      spectator,
      SOCKET_EVENTS.QUESTION_PROGRESS,
    );
    const playerProgressPromise = waitForEvent<QuestionProgressPayload>(
      player,
      SOCKET_EVENTS.QUESTION_PROGRESS,
    );
    const playerAckPromise = waitForEvent<AnswerAckPayload>(player, SOCKET_EVENTS.ANSWER_ACK);
    player.emit(SOCKET_EVENTS.ANSWER_SUBMIT, { questionIndex: 0, choice: [1] });
    expect(await playerAckPromise).toEqual({ accepted: true });

    const specProgress = await specProgressPromise;
    expect(specProgress.liveDistribution).toEqual([0, 1, 0, 0]);
    expect(specProgress.newlyAnsweredIds).toEqual([playerJoin.playerId]);

    const playerProgress = await playerProgressPromise;
    expect(playerProgress.liveDistribution).toBeUndefined();
    expect(playerProgress.answeredIds).toBeUndefined();
  });
});
