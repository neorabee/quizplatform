import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { io, type Socket } from "socket.io-client";
import {
  SOCKET_EVENTS,
  type AnswerAckPayload,
  type GameCountdownPayload,
  type GameEndedPayload,
  type LobbyUpdatePayload,
  type QuestionProgressPayload,
  type QuestionResultPayload,
  type QuestionShowPayload,
  type Quiz,
  type RoomCreateAck,
  type RoomJoinAck,
  type RoomRejoinAck,
  type RoomStateSnapshot,
} from "@quizblast/shared";
import { buildServer } from "./index.js";
import { MemoryQuizStore } from "./store/MemoryQuizStore.js";
import { MemoryStore } from "./store/MemoryStore.js";

async function startTestServer() {
  const quizStore = new MemoryQuizStore();
  const roomStore = new MemoryStore();
  const { app, io: ioServer } = await buildServer({
    quizStore,
    roomStore,
    logger: false,
    gcIntervalMs: 0,
  });
  await app.listen({ port: 0, host: "127.0.0.1" });
  const addr = app.server.address() as AddressInfo;
  const url = `http://127.0.0.1:${addr.port}`;

  return {
    url,
    app,
    ioServer,
    quizStore,
    roomStore,
    async close() {
      await app.close();
    },
  };
}

function connectClient(url: string, auth?: Record<string, unknown>): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const socket = io(url, {
      transports: ["websocket"],
      reconnection: false,
      timeout: 5000,
      ...(auth ? { auth } : {}),
    });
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
  questionCount = 2,
  timeLimitS = 5,
): Promise<Quiz> {
  return quizStore.create({
    ownerKey: "owner_test",
    title: "Realtime Test Quiz",
    quizType: "trivia",
    genre: "general",
    isPublic: false,
    questions: Array.from({ length: questionCount }, (_, idx) => ({
      type: "mcq",
      text: `Question ${idx + 1}?`,
      timeLimitS,
      options: ["A", "B", "C", "D"],
      correct: [1],
    })),
  });
}

describe("Socket.IO realtime server (§7.2, §7.5, §7.6)", () => {
  let server: Awaited<ReturnType<typeof startTestServer>>;
  const socketsToClose: Socket[] = [];

  beforeAll(async () => {
    server = await startTestServer();
  });

  afterAll(async () => {
    for (const s of socketsToClose) s.disconnect();
    await server.close();
  });

  async function newClient(): Promise<Socket> {
    const s = await connectClient(server.url);
    socketsToClose.push(s);
    return s;
  }

  it("supports room create/check/join, strips correct answers, restricts answeredIds & results, and blocks spectators", async () => {
    const quiz = await createDemoQuiz(server.quizStore, 1, 20);
    const host = await newClient();
    const player = await newClient();
    const spectator = await newClient();

    const hostStatePromise = waitForEvent<RoomStateSnapshot>(host, SOCKET_EVENTS.ROOM_STATE);
    const createAck = await emitAck<RoomCreateAck>(host, SOCKET_EVENTS.ROOM_CREATE, {
      quizId: quiz.id,
      ownerKey: "owner_test",
      settings: { autoAdvance: false, showLeaderboardEachRound: false },
    });
    expect(createAck.ok).toBe(true);
    if (!createAck.ok) throw new Error("create failed");
    const code = createAck.code;
    expect(code).toMatch(/^\d{6}$/);

    // HTTP room check sees the live room
    const checkRes = await server.app.inject({ method: "GET", url: `/rooms/${code}/check` });
    expect(checkRes.statusCode).toBe(200);
    expect(checkRes.json()).toMatchObject({
      exists: true,
      locked: false,
      requiresPassword: false,
      isPublic: false,
    });
    expect(checkRes.json()).not.toHaveProperty("quizTitle");
    expect(checkRes.json()).not.toHaveProperty("playerCount");
    expect(checkRes.json()).not.toHaveProperty("phase");

    const hostState = await hostStatePromise;
    expect(hostState.role).toBe("host");
    expect(hostState.phase).toBe("LOBBY");

    // Player joins
    const p1Lobby = waitForEvent<LobbyUpdatePayload>(host, SOCKET_EVENTS.LOBBY_UPDATE);
    const joinAck = await emitAck<RoomJoinAck>(player, SOCKET_EVENTS.ROOM_JOIN, {
      code,
      name: "Player One",
      avatarSeed: "fun-emoji:Player1",
      role: "player",
    });
    expect(joinAck.ok).toBe(true);
    if (!joinAck.ok) throw new Error("join failed");
    const lobbyAfterJoin = await p1Lobby;
    expect(lobbyAfterJoin.players.map((p) => p.name)).toEqual(["Player One"]);

    // Spectator joins
    const specJoinAck = await emitAck<RoomJoinAck>(spectator, SOCKET_EVENTS.ROOM_JOIN, {
      code,
      name: "Watcher",
      avatarSeed: "bottts:Watcher",
      role: "spectator",
    });
    expect(specJoinAck.ok).toBe(true);
    expect(specJoinAck.ok && specJoinAck.role).toBe("spectator");

    // Start game -> countdown -> question
    const countdownPromise = waitForEvent<GameCountdownPayload>(host, SOCKET_EVENTS.GAME_COUNTDOWN);
    const questionPromise = waitForEvent<QuestionShowPayload>(player, SOCKET_EVENTS.QUESTION_SHOW);
    host.emit(SOCKET_EVENTS.HOST_START);
    const countdown = await countdownPromise;
    expect(countdown.totalQuestions).toBe(1);

    host.emit(SOCKET_EVENTS.HOST_NEXT); // skip 3s countdown straight into active question
    const question = await questionPromise;
    expect(question.index).toBe(0);
    expect("correct" in question).toBe(false);
    expect(JSON.stringify(question)).not.toContain('"correct"');

    // Spectator cannot submit answers
    const specAckPromise = waitForEvent<AnswerAckPayload>(spectator, SOCKET_EVENTS.ANSWER_ACK);
    spectator.emit(SOCKET_EVENTS.ANSWER_SUBMIT, { questionIndex: 0, choice: [1] });
    expect(await specAckPromise).toEqual({ accepted: false, reason: "spectator" });

    // Attach listeners before submitting (early finish fires question:result synchronously inside submit)
    const ackPromise = waitForEvent<AnswerAckPayload>(player, SOCKET_EVENTS.ANSWER_ACK);
    const progressHostPromise = waitForEvent<QuestionProgressPayload>(
      host,
      SOCKET_EVENTS.QUESTION_PROGRESS,
    );
    const progressPlayerPromise = waitForEvent<QuestionProgressPayload>(
      player,
      SOCKET_EVENTS.QUESTION_PROGRESS,
    );
    const hostResultPromise = waitForEvent<QuestionResultPayload>(
      host,
      SOCKET_EVENTS.QUESTION_RESULT,
    );
    const playerResultPromise = waitForEvent<QuestionResultPayload>(
      player,
      SOCKET_EVENTS.QUESTION_RESULT,
    );

    player.emit(SOCKET_EVENTS.ANSWER_SUBMIT, { questionIndex: 0, choice: [1] });

    expect(await ackPromise).toEqual({ accepted: true });
    const hostProgress = await progressHostPromise;
    const playerProgress = await progressPlayerPromise;
    expect(hostProgress.newlyAnsweredIds).toEqual([joinAck.playerId]);
    expect(hostProgress.answeredIds).toBeUndefined();
    expect(playerProgress).toEqual({ answeredCount: 1, totalPlayers: 1 });
    expect("answeredIds" in playerProgress).toBe(false);

    const hostResult = await hostResultPromise;
    const playerResult = await playerResultPromise;
    expect(hostResult.correct).toEqual([1]);
    expect(hostResult.distribution).toEqual([0, 1, 0, 0]);
    expect(hostResult.perPlayer).toHaveLength(1);
    expect(hostResult.perPlayer?.[0]?.correct).toBe(true);

    // Player receives only their own row via `you`, never perPlayer
    expect(playerResult.perPlayer).toBeUndefined();
    expect(playerResult.you).toMatchObject({
      playerId: joinAck.playerId,
      correct: true,
    });
    expect(playerResult.you?.pointsGained).toBeGreaterThanOrEqual(950);
  });

  it("restores full state on rejoin after socket drop mid-question and rejects duplicate answers", async () => {
    const quiz = await createDemoQuiz(server.quizStore, 1, 20);
    const host = await newClient();
    const createAck = await emitAck<RoomCreateAck>(host, SOCKET_EVENTS.ROOM_CREATE, {
      quizId: quiz.id,
      ownerKey: "owner_test",
      settings: { autoAdvance: false, showLeaderboardEachRound: false },
    });
    if (!createAck.ok) throw new Error("create failed");
    const code = createAck.code;

    // Host auth via hostToken works on rejoin
    const hostRejoinStatePromise = waitForEvent<RoomStateSnapshot>(host, SOCKET_EVENTS.ROOM_STATE);
    const hostRejoinAck = await emitAck<RoomRejoinAck>(host, SOCKET_EVENTS.ROOM_REJOIN, {
      code,
      hostToken: createAck.hostToken,
    });
    expect(hostRejoinAck).toEqual({ ok: true, role: "host" });
    const hostRejoinState = await hostRejoinStatePromise;
    expect(hostRejoinState.role).toBe("host");

    // Player 1 joins and gets state
    const p1 = await newClient();
    const p1StatePromise = waitForEvent<RoomStateSnapshot>(p1, SOCKET_EVENTS.ROOM_STATE);
    const p1Join = await emitAck<RoomJoinAck>(p1, SOCKET_EVENTS.ROOM_JOIN, {
      code,
      name: "Flaky Fox",
      avatarSeed: "thumbs:Flaky",
      role: "player",
    });
    if (!p1Join.ok) throw new Error("join failed");
    await p1StatePromise;

    // Player 2 joins
    const p2 = await newClient();
    const p2Join = await emitAck<RoomJoinAck>(p2, SOCKET_EVENTS.ROOM_JOIN, {
      code,
      name: "Steady Sam",
      avatarSeed: "fun-emoji:Steady",
      role: "player",
    });
    if (!p2Join.ok) throw new Error("p2 join failed");

    // Start and skip countdown to question
    const countdownPromise = waitForEvent<GameCountdownPayload>(host, SOCKET_EVENTS.GAME_COUNTDOWN);
    const qHostPromise = waitForEvent<QuestionShowPayload>(host, SOCKET_EVENTS.QUESTION_SHOW);
    host.emit(SOCKET_EVENTS.HOST_START);
    await countdownPromise;
    host.emit(SOCKET_EVENTS.HOST_NEXT);
    await qHostPromise;

    // p1 answers then drops socket mid-question
    const p1Ack = waitForEvent<AnswerAckPayload>(p1, SOCKET_EVENTS.ANSWER_ACK);
    p1.emit(SOCKET_EVENTS.ANSWER_SUBMIT, { questionIndex: 0, choice: [1] });
    expect(await p1Ack).toEqual({ accepted: true });
    p1.disconnect();
    await new Promise((r) => setTimeout(r, 120));

    // Server keeps p1's score and answers, marks connected:false
    const hostRoom = await server.roomStore.get(code);
    expect(hostRoom?.getParticipant(p1Join.playerId)?.connected).toBe(false);
    expect(hostRoom?.getParticipant(p1Join.playerId)?.score).toBeGreaterThan(0);
    expect(hostRoom?.phase).toBe("QUESTION_ACTIVE");

    // Reconnect p1 on a brand-new socket
    const p1Reconnected = await newClient();
    const rejoinStatePromise = waitForEvent<RoomStateSnapshot>(
      p1Reconnected,
      SOCKET_EVENTS.ROOM_STATE,
    );
    const rejoinAck = await emitAck<RoomRejoinAck>(p1Reconnected, SOCKET_EVENTS.ROOM_REJOIN, {
      code,
      playerId: p1Join.playerId,
      reconnectToken: p1Join.reconnectToken,
    });
    expect(rejoinAck).toEqual({ ok: true, role: "player" });
    const rejoinState = await rejoinStatePromise;
    expect(rejoinState.role).toBe("player");
    expect(rejoinState.phase).toBe("QUESTION_ACTIVE");
    expect(rejoinState.currentQuestion?.endsAt).toBeGreaterThan(Date.now());
    expect(rejoinState.hasAnswered).toBe(true);
    expect(rejoinState.submittedChoice).toEqual([1]);
    expect(rejoinState.you?.score).toBeGreaterThan(0);

    // Bad reconnect token rejected
    const rogue = await newClient();
    const rogueAck = await emitAck<RoomRejoinAck>(rogue, SOCKET_EVENTS.ROOM_REJOIN, {
      code,
      playerId: p1Join.playerId,
      reconnectToken: "totally_wrong_token",
    });
    expect(rogueAck.ok).toBe(false);

    // Duplicate answer after reconnect is rejected as duplicate while question still active
    const dupPromise = waitForEvent<AnswerAckPayload>(p1Reconnected, SOCKET_EVENTS.ANSWER_ACK);
    p1Reconnected.emit(SOCKET_EVENTS.ANSWER_SUBMIT, { questionIndex: 0, choice: [0] });
    expect(await dupPromise).toEqual({ accepted: false, reason: "duplicate" });

    // p2 answers -> all connected answered -> question result
    const resultPromise = waitForEvent<QuestionResultPayload>(host, SOCKET_EVENTS.QUESTION_RESULT);
    p2.emit(SOCKET_EVENTS.ANSWER_SUBMIT, { questionIndex: 0, choice: [2] });
    const result = await resultPromise;
    expect(result.perPlayer).toHaveLength(2);
  });

  it("sends each player their own shuffled option order and scores by displayed choice", async () => {
    const quiz = await createDemoQuiz(server.quizStore, 1, 20);
    const host = await newClient();
    const p1 = await newClient();
    const p2 = await newClient();
    const createAck = await emitAck<RoomCreateAck>(host, SOCKET_EVENTS.ROOM_CREATE, {
      quizId: quiz.id,
      ownerKey: "owner_test",
      settings: { autoAdvance: false, showLeaderboardEachRound: false, shuffleOptions: true },
    });
    if (!createAck.ok) throw new Error("create failed");
    const code = createAck.code;

    const p1State = waitForEvent<RoomStateSnapshot>(p1, SOCKET_EVENTS.ROOM_STATE);
    const p1Join = await emitAck<RoomJoinAck>(p1, SOCKET_EVENTS.ROOM_JOIN, {
      code,
      name: "Shuffle One",
      avatarSeed: "fun-emoji:1",
      role: "player",
    });
    if (!p1Join.ok) throw new Error("p1 join failed");
    await p1State;

    const p2State = waitForEvent<RoomStateSnapshot>(p2, SOCKET_EVENTS.ROOM_STATE);
    const p2Join = await emitAck<RoomJoinAck>(p2, SOCKET_EVENTS.ROOM_JOIN, {
      code,
      name: "Shuffle Two",
      avatarSeed: "fun-emoji:2",
      role: "player",
    });
    if (!p2Join.ok) throw new Error("p2 join failed");
    await p2State;

    const hostQuestion = waitForEvent<QuestionShowPayload>(host, SOCKET_EVENTS.QUESTION_SHOW);
    const p1Question = waitForEvent<QuestionShowPayload>(p1, SOCKET_EVENTS.QUESTION_SHOW);
    const p2Question = waitForEvent<QuestionShowPayload>(p2, SOCKET_EVENTS.QUESTION_SHOW);
    host.emit(SOCKET_EVENTS.HOST_START);
    host.emit(SOCKET_EVENTS.HOST_NEXT);

    const [hostQ, p1Q, p2Q] = await Promise.all([hostQuestion, p1Question, p2Question]);
    expect(hostQ.options).toEqual(["A", "B", "C", "D"]);
    expect([...p1Q.options].sort()).toEqual(["A", "B", "C", "D"]);
    expect([...p2Q.options].sort()).toEqual(["A", "B", "C", "D"]);

    const p1Ack = waitForEvent<AnswerAckPayload>(p1, SOCKET_EVENTS.ANSWER_ACK);
    const p2Ack = waitForEvent<AnswerAckPayload>(p2, SOCKET_EVENTS.ANSWER_ACK);
    const p1ResultPromise = waitForEvent<QuestionResultPayload>(p1, SOCKET_EVENTS.QUESTION_RESULT);
    const p2ResultPromise = waitForEvent<QuestionResultPayload>(p2, SOCKET_EVENTS.QUESTION_RESULT);
    const hostResultPromise = waitForEvent<QuestionResultPayload>(
      host,
      SOCKET_EVENTS.QUESTION_RESULT,
    );

    p1.emit(SOCKET_EVENTS.ANSWER_SUBMIT, {
      questionIndex: 0,
      choice: [p1Q.options.indexOf("B")],
    });
    p2.emit(SOCKET_EVENTS.ANSWER_SUBMIT, {
      questionIndex: 0,
      choice: [p2Q.options.indexOf("B")],
    });
    expect(await p1Ack).toEqual({ accepted: true });
    expect(await p2Ack).toEqual({ accepted: true });

    const [hostResult, p1Result, p2Result] = await Promise.all([
      hostResultPromise,
      p1ResultPromise,
      p2ResultPromise,
    ]);
    expect(hostResult.correct).toEqual([1]);
    expect(hostResult.distribution).toEqual([0, 2, 0, 0]);
    expect(p1Result.you?.correct).toBe(true);
    expect(p2Result.you?.correct).toBe(true);
    expect(p1Result.correct).toEqual([p1Q.options.indexOf("B")]);
    expect(p2Result.correct).toEqual([p2Q.options.indexOf("B")]);
  });

  it("plays a full headless game with 50 bots start to podium", async () => {
    const quiz = await createDemoQuiz(server.quizStore, 3, 5);
    const host = await newClient();
    const createAck = await emitAck<RoomCreateAck>(host, SOCKET_EVENTS.ROOM_CREATE, {
      quizId: quiz.id,
      ownerKey: "owner_test",
      settings: { autoAdvance: false, showLeaderboardEachRound: true },
    });
    if (!createAck.ok) throw new Error("create failed");
    const code = createAck.code;

    const BOT_COUNT = 50;
    const botSockets: Socket[] = [];
    let botsFinished = 0;

    const hostLobbyReady = new Promise<void>((resolve) => {
      const check = (payload: LobbyUpdatePayload) => {
        if (payload.players.length === BOT_COUNT) {
          host.off(SOCKET_EVENTS.LOBBY_UPDATE, check);
          resolve();
        }
      };
      host.on(SOCKET_EVENTS.LOBBY_UPDATE, check);
    });

    // Spawn 50 bots joining concurrently and answering immediately on question:show
    await Promise.all(
      Array.from({ length: BOT_COUNT }, async (_, idx) => {
        const bot = await newClient();
        botSockets.push(bot);
        const ack = await emitAck<RoomJoinAck>(bot, SOCKET_EVENTS.ROOM_JOIN, {
          code,
          name: `Bot ${idx + 1}`,
          avatarSeed: `bottts:bot-${idx + 1}`,
          role: "player",
        });
        if (!ack.ok) throw new Error(`bot join failed: ${ack.error.message}`);

        const answeredIdx = new Set<number>();
        bot.on(SOCKET_EVENTS.QUESTION_SHOW, (q: QuestionShowPayload) => {
          if (answeredIdx.has(q.index)) return;
          answeredIdx.add(q.index);
          bot.emit(SOCKET_EVENTS.ANSWER_SUBMIT, {
            questionIndex: q.index,
            choice: [idx % q.options.length],
          });
        });

        bot.on(SOCKET_EVENTS.GAME_ENDED, () => {
          botsFinished += 1;
        });
      }),
    );

    await hostLobbyReady;
    await new Promise((r) => setTimeout(r, 80));

    const endedPromise = waitForEvent<GameEndedPayload>(host, SOCKET_EVENTS.GAME_ENDED, 20_000);

    let totalQuestions = 3;
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
    let finished = false;

    host.on(SOCKET_EVENTS.GAME_COUNTDOWN, (payload: GameCountdownPayload) => {
      totalQuestions = payload.totalQuestions;
      setTimeout(() => {
        if (!finished) host.emit(SOCKET_EVENTS.HOST_NEXT);
      }, 60);
    });

    host.on(SOCKET_EVENTS.QUESTION_SHOW, () => {
      if (fallbackTimer) clearTimeout(fallbackTimer);
      fallbackTimer = setTimeout(() => {
        fallbackTimer = null;
        if (!finished) host.emit(SOCKET_EVENTS.HOST_NEXT);
      }, 1500);
    });

    host.on(SOCKET_EVENTS.QUESTION_RESULT, (payload: QuestionResultPayload) => {
      if (fallbackTimer) {
        clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
      const isLast = payload.questionIndex >= totalQuestions - 1;

      // RESULT -> LEADERBOARD
      setTimeout(() => {
        if (!finished) host.emit(SOCKET_EVENTS.HOST_NEXT);
      }, 80);
      // LEADERBOARD -> next COUNTDOWN (or PODIUM on last)
      setTimeout(() => {
        if (!finished) host.emit(SOCKET_EVENTS.HOST_NEXT);
      }, 180);
      if (isLast) {
        // PODIUM -> ENDED
        setTimeout(() => {
          if (!finished) host.emit(SOCKET_EVENTS.HOST_NEXT);
        }, 320);
      }
    });

    host.emit(SOCKET_EVENTS.HOST_START);
    const ended = await endedPromise;
    finished = true;
    if (fallbackTimer) clearTimeout(fallbackTimer);

    expect(ended.stats.totalPlayers).toBe(BOT_COUNT);
    expect(ended.stats.totalQuestions).toBe(3);
    expect(ended.podium).toHaveLength(3);
    expect(ended.leaderboard).toHaveLength(BOT_COUNT);
    expect(ended.leaderboard[0]?.score).toBeGreaterThan(0);

    await new Promise((r) => setTimeout(r, 150));
    expect(botsFinished).toBe(BOT_COUNT);
    expect(botSockets).toHaveLength(BOT_COUNT);
  }, 25_000);

  it("enforces host-only controls and room lock", async () => {
    const quiz = await createDemoQuiz(server.quizStore, 1, 5);
    const host = await newClient();
    const intruder = await newClient();

    const createAck = await emitAck<RoomCreateAck>(host, SOCKET_EVENTS.ROOM_CREATE, {
      quizId: quiz.id,
      ownerKey: "owner_test",
    });
    if (!createAck.ok) throw new Error("create failed");
    const code = createAck.code;

    // Intruder cannot start or lock room without host session
    const errPromise = waitForEvent<{ code: string }>(intruder, SOCKET_EVENTS.ERROR);
    intruder.emit(SOCKET_EVENTS.HOST_START);
    const err = await errPromise;
    expect(err.code).toBe("unauthorized");

    // Host locks room -> join rejected
    host.emit(SOCKET_EVENTS.HOST_LOCK, { locked: true });
    await new Promise((r) => setTimeout(r, 80));
    const joinAck = await emitAck<RoomJoinAck>(intruder, SOCKET_EVENTS.ROOM_JOIN, {
      code,
      name: "TooLate",
      avatarSeed: "fun-emoji:Late",
      role: "player",
    });
    expect(joinAck.ok).toBe(false);
    if (!joinAck.ok) expect(joinAck.error.code).toBe("room_locked");
  });

  it("time:ping replies with time:pong serverNow for clock sync", async () => {
    const client = await newClient();
    const before = Date.now();
    const pongPromise = waitForEvent<{ t0: number; serverNow: number }>(
      client,
      SOCKET_EVENTS.TIME_PONG,
    );
    const t0 = Date.now();
    client.emit(SOCKET_EVENTS.TIME_PING, { t0 });
    const pong = await pongPromise;
    expect(pong.t0).toBe(t0);
    expect(pong.serverNow).toBeGreaterThanOrEqual(before);
    expect(pong.serverNow).toBeLessThanOrEqual(Date.now() + 10);
  });

  it("only lets the quiz owner (or a signed-in account owner) host a private quiz", async () => {
    const privateQuiz = await server.quizStore.create({
      ownerKey: "owner_alice",
      title: "Alice Private Quiz",
      quizType: "trivia",
      genre: "general",
      isPublic: false,
      questions: [
        {
          type: "mcq",
          text: "Secret?",
          timeLimitS: 20,
          options: ["Yes", "No"],
          correct: [0],
        },
      ],
    });
    const publicQuiz = await server.quizStore.create({
      ownerKey: "owner_alice",
      title: "Alice Public Quiz",
      quizType: "trivia",
      genre: "general",
      isPublic: true,
      questions: [
        {
          type: "mcq",
          text: "Public?",
          timeLimitS: 20,
          options: ["Yes", "No"],
          correct: [0],
        },
      ],
    });

    const attacker = await newClient();
    const forbiddenAck = await emitAck<RoomCreateAck>(attacker, SOCKET_EVENTS.ROOM_CREATE, {
      quizId: privateQuiz.id,
      ownerKey: "owner_mallory",
    });
    expect(forbiddenAck.ok).toBe(false);
    if (!forbiddenAck.ok) expect(forbiddenAck.error.code).toBe("forbidden");

    const attackerNoKey = await newClient();
    const forbiddenNoKey = await emitAck<RoomCreateAck>(attackerNoKey, SOCKET_EVENTS.ROOM_CREATE, {
      quizId: privateQuiz.id,
    });
    expect(forbiddenNoKey.ok).toBe(false);
    if (!forbiddenNoKey.ok) expect(forbiddenNoKey.error.code).toBe("forbidden");

    const publicAck = await emitAck<RoomCreateAck>(attacker, SOCKET_EVENTS.ROOM_CREATE, {
      quizId: publicQuiz.id,
      ownerKey: "owner_mallory",
    });
    expect(publicAck.ok).toBe(true);

    const owner = await newClient();
    const ownerAck = await emitAck<RoomCreateAck>(owner, SOCKET_EVENTS.ROOM_CREATE, {
      quizId: privateQuiz.id,
      ownerKey: "owner_alice",
    });
    expect(ownerAck.ok).toBe(true);

    // Signed-in owner is authenticated by bearer token in the socket handshake.
    const loginRes = await server.app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { username: "Socket Owner", password: "quizpass123" },
    });
    expect(loginRes.statusCode).toBe(200);
    const token = loginRes.json().token as string;
    const createRes = await server.app.inject({
      method: "POST",
      url: "/quizzes",
      headers: { authorization: `Bearer ${token}` },
      payload: {
        title: "Account Private Quiz",
        questions: [
          {
            type: "mcq",
            text: "Mine?",
            timeLimitS: 20,
            options: ["Yes", "No"],
            correct: [0],
          },
        ],
      },
    });
    expect(createRes.statusCode).toBe(201);
    const accountQuiz = createRes.json() as Quiz;

    const signedIn = await connectClient(server.url, { token });
    socketsToClose.push(signedIn);
    const signedInAck = await emitAck<RoomCreateAck>(signedIn, SOCKET_EVENTS.ROOM_CREATE, {
      quizId: accountQuiz.id,
      ownerKey: "owner_someone_else",
    });
    expect(signedInAck.ok).toBe(true);

    const guest = await newClient();
    const guestAck = await emitAck<RoomCreateAck>(guest, SOCKET_EVENTS.ROOM_CREATE, {
      quizId: accountQuiz.id,
      ownerKey: "owner_someone_else",
    });
    expect(guestAck.ok).toBe(false);
  });

  it("clears the kicked player's socket rooms and stops room broadcasts", async () => {
    const quiz = await createDemoQuiz(server.quizStore, 1, 10);
    const host = await newClient();
    const player = await newClient();
    const createAck = await emitAck<RoomCreateAck>(host, SOCKET_EVENTS.ROOM_CREATE, {
      quizId: quiz.id,
      ownerKey: "owner_test",
    });
    if (!createAck.ok) throw new Error("create failed");
    const code = createAck.code;
    const joinAck = await emitAck<RoomJoinAck>(player, SOCKET_EVENTS.ROOM_JOIN, {
      code,
      name: "Kick Target",
      avatarSeed: "fun-emoji:Kick",
      role: "player",
    });
    if (!joinAck.ok) throw new Error("join failed");

    const kickedPromise = waitForEvent<{ reason: string }>(player, SOCKET_EVENTS.PLAYER_KICKED);
    host.emit(SOCKET_EVENTS.HOST_KICK, { playerId: joinAck.playerId });
    expect((await kickedPromise).reason).toBe("kicked_by_host");

    let sawRoomEvent = false;
    player.on(SOCKET_EVENTS.GAME_COUNTDOWN, () => {
      sawRoomEvent = true;
    });
    const countdownPromise = waitForEvent(host, SOCKET_EVENTS.GAME_COUNTDOWN);
    host.emit(SOCKET_EVENTS.HOST_START);
    await countdownPromise;
    await new Promise((resolve) => setTimeout(resolve, 120));
    expect(sawRoomEvent).toBe(false);

    const room = await server.roomStore.get(code);
    expect(room?.getParticipant(joinAck.playerId)).toBeUndefined();

    // Kicked socket cannot answer anymore either.
    const ackPromise = waitForEvent<AnswerAckPayload>(player, SOCKET_EVENTS.ANSWER_ACK);
    player.emit(SOCKET_EVENTS.ANSWER_SUBMIT, { questionIndex: 0, choice: [1] });
    expect(await ackPromise).toEqual({ accepted: false, reason: "not_in_room" });
  });

  it("detaches a socket from its old room when it joins another room", async () => {
    const quizA = await createDemoQuiz(server.quizStore, 1, 10);
    const quizB = await createDemoQuiz(server.quizStore, 1, 10);
    const hostA = await newClient();
    const hostB = await newClient();
    const player = await newClient();

    const roomAAck = await emitAck<RoomCreateAck>(hostA, SOCKET_EVENTS.ROOM_CREATE, {
      quizId: quizA.id,
      ownerKey: "owner_test",
    });
    const roomBAck = await emitAck<RoomCreateAck>(hostB, SOCKET_EVENTS.ROOM_CREATE, {
      quizId: quizB.id,
      ownerKey: "owner_test",
    });
    if (!roomAAck.ok || !roomBAck.ok) throw new Error("create failed");

    const joinA = await emitAck<RoomJoinAck>(player, SOCKET_EVENTS.ROOM_JOIN, {
      code: roomAAck.code,
      name: "Switcher",
      avatarSeed: "fun-emoji:Switch",
      role: "player",
    });
    if (!joinA.ok) throw new Error("join A failed");
    const joinB = await emitAck<RoomJoinAck>(player, SOCKET_EVENTS.ROOM_JOIN, {
      code: roomBAck.code,
      name: "Switcher",
      avatarSeed: "fun-emoji:Switch",
      role: "player",
    });
    if (!joinB.ok) throw new Error("join B failed");

    const roomA = await server.roomStore.get(roomAAck.code);
    expect(roomA?.getParticipant(joinA.playerId)?.connected).toBe(false);
    const roomB = await server.roomStore.get(roomBAck.code);
    expect(roomB?.getParticipant(joinB.playerId)?.connected).toBe(true);
  });

  it("returns an error instead of crashing when a room store call rejects", async () => {
    const originalGet = server.roomStore.get.bind(server.roomStore);
    server.roomStore.get = async () => {
      throw new Error("redis-down");
    };
    try {
      const client = await newClient();
      const errorPromise = waitForEvent<{ code: string }>(client, SOCKET_EVENTS.ERROR);
      const ack = await emitAck<RoomJoinAck>(client, SOCKET_EVENTS.ROOM_JOIN, {
        code: "123456",
        name: "Oops",
        avatarSeed: "fun-emoji:Oops",
        role: "player",
      });
      expect(ack.ok).toBe(false);
      if (!ack.ok) expect(ack.error.code).toBe("internal_error");
      expect((await errorPromise).code).toBe("internal_error");
    } finally {
      server.roomStore.get = originalGet;
    }

    // Server and socket handler remain healthy afterward.
    const quiz = await createDemoQuiz(server.quizStore, 1, 10);
    const host = await newClient();
    const ack = await emitAck<RoomCreateAck>(host, SOCKET_EVENTS.ROOM_CREATE, {
      quizId: quiz.id,
      ownerKey: "owner_test",
    });
    expect(ack.ok).toBe(true);
  });

  it("limits password guesses and hides private room metadata in room checks", async () => {
    const quiz = await createDemoQuiz(server.quizStore, 1, 10);
    const host = await newClient();
    const createAck = await emitAck<RoomCreateAck>(host, SOCKET_EVENTS.ROOM_CREATE, {
      quizId: quiz.id,
      ownerKey: "owner_test",
      settings: { password: "pickle", isPublic: false },
    });
    if (!createAck.ok) throw new Error("create failed");
    const code = createAck.code;

    const checkRes = await server.app.inject({ method: "GET", url: `/rooms/${code}/check` });
    expect(checkRes.json()).toMatchObject({
      exists: true,
      requiresPassword: true,
      isPublic: false,
    });
    expect(checkRes.json()).not.toHaveProperty("quizTitle");
    expect(checkRes.json()).not.toHaveProperty("phase");
    expect(checkRes.json()).not.toHaveProperty("playerCount");

    const guesser = await newClient();
    let lastAck: RoomJoinAck | undefined;
    for (let attempt = 0; attempt < 7; attempt++) {
      lastAck = await emitAck<RoomJoinAck>(guesser, SOCKET_EVENTS.ROOM_JOIN, {
        code,
        name: `Guesser ${attempt}`,
        avatarSeed: "fun-emoji:Guess",
        role: "player",
        password: "wrong",
      });
      if (!lastAck.ok && lastAck.error.code === "rate_limited") break;
    }
    expect(lastAck?.ok).toBe(false);
    if (lastAck && !lastAck.ok) expect(lastAck.error.code).toBe("rate_limited");
  });
});
