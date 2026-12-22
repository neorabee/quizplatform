import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { io, type Socket } from "socket.io-client";
import {
  SOCKET_EVENTS,
  type AnswerAckPayload,
  type GameCountdownPayload,
  type GameEndedPayload,
  type QuestionShowPayload,
  type RoomCreateAck,
  type RoomJoinAck,
} from "@quizblast/shared";
import { buildServer } from "./index.js";
import { MemoryHistoryStore } from "./store/MemoryHistoryStore.js";
import { MemoryQuizStore } from "./store/MemoryQuizStore.js";
import { MemoryStore } from "./store/MemoryStore.js";

async function startTestServer() {
  const quizStore = new MemoryQuizStore();
  const roomStore = new MemoryStore();
  const historyStore = new MemoryHistoryStore();
  const { app } = await buildServer({
    quizStore,
    roomStore,
    historyStore,
    logger: false,
    gcIntervalMs: 0,
  });
  await app.listen({ port: 0, host: "127.0.0.1" });
  const addr = app.server.address() as AddressInfo;
  return { url: `http://127.0.0.1:${addr.port}`, app, quizStore, roomStore, historyStore };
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

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("Phase 11 - game history persistence & analytics", () => {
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

  it("persists a finished game and serves summaries, analytics and player stats", async () => {
    const quiz = await server.quizStore.create({
      ownerKey: "owner_hist",
      title: "History Quiz",
      quizType: "trivia",
      genre: "general",
      isPublic: false,
      questions: [
        {
          type: "mcq",
          text: "Q one?",
          timeLimitS: 20,
          options: ["A", "B", "C", "D"],
          correct: [1],
        },
        {
          type: "mcq",
          text: "Q two?",
          timeLimitS: 20,
          options: ["A", "B", "C", "D"],
          correct: [2],
        },
      ],
    });

    const host = await newClient();
    const p1 = await newClient();
    const p2 = await newClient();

    const createAck = await emitAck<RoomCreateAck>(host, SOCKET_EVENTS.ROOM_CREATE, {
      quizId: quiz.id,
      ownerKey: "owner_hist",
      settings: { autoAdvance: false, showLeaderboardEachRound: false },
    });
    if (!createAck.ok) throw new Error("create failed");
    const code = createAck.code;

    const p1Join = await emitAck<RoomJoinAck>(p1, SOCKET_EVENTS.ROOM_JOIN, {
      code,
      name: "Alice",
      avatarSeed: "fun-emoji:Alice",
      role: "player",
    });
    const p2Join = await emitAck<RoomJoinAck>(p2, SOCKET_EVENTS.ROOM_JOIN, {
      code,
      name: "Bob",
      avatarSeed: "bottts:Bob",
      role: "player",
    });
    if (!p1Join.ok || !p2Join.ok) throw new Error("joins failed");

    // Start -> COUNTDOWN -> Q1
    const countdownPromise = waitForEvent<GameCountdownPayload>(host, SOCKET_EVENTS.GAME_COUNTDOWN);
    host.emit(SOCKET_EVENTS.HOST_START);
    await countdownPromise;
    const q1Promise = waitForEvent<QuestionShowPayload>(p1, SOCKET_EVENTS.QUESTION_SHOW);
    host.emit(SOCKET_EVENTS.HOST_NEXT);
    await q1Promise;

    // Alice answers Q1 correctly after a short delay; Bob answers Q1 wrong
    await sleep(60);
    const a1Promise = waitForEvent<AnswerAckPayload>(p1, SOCKET_EVENTS.ANSWER_ACK);
    p1.emit(SOCKET_EVENTS.ANSWER_SUBMIT, { questionIndex: 0, choice: [1] });
    expect(await a1Promise).toEqual({ accepted: true });

    const a2Promise = waitForEvent<AnswerAckPayload>(p2, SOCKET_EVENTS.ANSWER_ACK);
    p2.emit(SOCKET_EVENTS.ANSWER_SUBMIT, { questionIndex: 0, choice: [0] });
    expect(await a2Promise).toEqual({ accepted: true });

    // Early finish (both answered) -> host advances to Q2 countdown -> skip countdown -> Q2 active
    const q2Countdown = waitForEvent<GameCountdownPayload>(host, SOCKET_EVENTS.GAME_COUNTDOWN);
    host.emit(SOCKET_EVENTS.HOST_NEXT);
    const q2Cd = await q2Countdown;
    expect(q2Cd.questionIndex).toBe(1);

    const q2Promise = waitForEvent<QuestionShowPayload>(p1, SOCKET_EVENTS.QUESTION_SHOW);
    host.emit(SOCKET_EVENTS.HOST_NEXT);
    await q2Promise;

    // Alice answers Q2 wrong; Bob does not answer; host closes question manually
    const a3Promise = waitForEvent<AnswerAckPayload>(p1, SOCKET_EVENTS.ANSWER_ACK);
    p1.emit(SOCKET_EVENTS.ANSWER_SUBMIT, { questionIndex: 1, choice: [0] });
    expect(await a3Promise).toEqual({ accepted: true });
    host.emit(SOCKET_EVENTS.HOST_NEXT); // QUESTION_ACTIVE -> QUESTION_RESULT

    // Give finalize event a tick, then advance to PODIUM -> ENDED
    await sleep(40);
    const podiumPromise = waitForEvent<GameEndedPayload>(host, SOCKET_EVENTS.GAME_PODIUM);
    host.emit(SOCKET_EVENTS.HOST_NEXT);
    await podiumPromise;

    const endedPromise = waitForEvent<GameEndedPayload>(host, SOCKET_EVENTS.GAME_ENDED);
    host.emit(SOCKET_EVENTS.HOST_NEXT);
    await endedPromise;

    // Persistence is kicked off asynchronously on game:ended - poll the HTTP API
    let games: Array<{ id: string; quizTitle: string; code: string; winnerName: string | null }> =
      [];
    for (let attempt = 0; attempt < 40; attempt++) {
      const res = await server.app.inject({
        method: "GET",
        url: "/history?ownerKey=owner_hist",
      });
      expect(res.statusCode).toBe(200);
      games = res.json().games;
      if (games.length > 0) break;
      await sleep(25);
    }
    expect(games).toHaveLength(1);
    const gameSummary = games[0]!;
    expect(gameSummary.quizTitle).toBe("History Quiz");
    expect(gameSummary.code).toBe(code);
    expect(gameSummary.winnerName).toBe("Alice");

    // Full analytics for the owner
    const detailRes = await server.app.inject({
      method: "GET",
      url: `/history/${gameSummary.id}?ownerKey=owner_hist`,
    });
    expect(detailRes.statusCode).toBe(200);
    const analytics = detailRes.json();
    expect(analytics.game.playerCount).toBe(2);
    expect(analytics.game.totalQuestions).toBe(2);
    expect(analytics.game.averageAccuracy).toBeCloseTo(0.25, 5);
    expect(typeof analytics.game.averageResponseMs).toBe("number");

    expect(analytics.players).toHaveLength(2);
    const alice = analytics.players.find((p: { name: string }) => p.name === "Alice");
    const bob = analytics.players.find((p: { name: string }) => p.name === "Bob");
    expect(alice).toMatchObject({
      rank: 1,
      correctCount: 1,
      totalQuestions: 2,
      accuracy: 0.5,
      answeredCount: 2,
    });
    expect(typeof alice.averageResponseMs).toBe("number");
    expect(bob).toMatchObject({
      rank: 2,
      correctCount: 0,
      totalQuestions: 2,
      accuracy: 0,
      answeredCount: 1,
    });
    expect(bob.averageResponseMs).not.toBeNull(); // only Q1 answered is averaged

    // Hardest questions: Q2 (0/2 correct) before Q1 (1/2 correct)
    expect(analytics.hardestQuestions[0]).toMatchObject({
      questionIdx: 1,
      prompt: "Q two?",
      correctCount: 0,
      totalPlayers: 2,
      accuracy: 0,
    });
    expect(analytics.hardestQuestions[1]).toMatchObject({
      questionIdx: 0,
      prompt: "Q one?",
      correctCount: 1,
      totalPlayers: 2,
      accuracy: 0.5,
    });

    // Player-specific history lookup requires an owner credential or the player's token.
    const anonymousPlayerRes = await server.app.inject({
      method: "GET",
      url: `/history/player/${p1Join.playerId}`,
    });
    expect(anonymousPlayerRes.statusCode).toBe(401);

    const wrongOwnerPlayerRes = await server.app.inject({
      method: "GET",
      url: `/history/player/${p1Join.playerId}?ownerKey=someone_else`,
    });
    expect(wrongOwnerPlayerRes.statusCode).toBe(404);

    const wrongTokenPlayerRes = await server.app.inject({
      method: "GET",
      url: `/history/player/${p1Join.playerId}`,
      headers: { "x-player-token": "rt_wrong_token" },
    });
    expect(wrongTokenPlayerRes.statusCode).toBe(404);

    const ownerPlayerRes = await server.app.inject({
      method: "GET",
      url: `/history/player/${p1Join.playerId}?ownerKey=owner_hist`,
    });
    expect(ownerPlayerRes.statusCode).toBe(200);
    const playerHistory = ownerPlayerRes.json();
    expect(playerHistory.game.id).toBe(gameSummary.id);
    expect(playerHistory.player).toMatchObject({
      rank: 1,
      correctCount: 1,
      accuracy: 0.5,
    });

    const tokenPlayerRes = await server.app.inject({
      method: "GET",
      url: `/history/player/${p1Join.playerId}`,
      headers: { "x-player-token": p1Join.reconnectToken },
    });
    expect(tokenPlayerRes.statusCode).toBe(200);
    expect(tokenPlayerRes.json().game.id).toBe(gameSummary.id);

    // Ownership / validation / not-found guards
    const wrongOwner = await server.app.inject({
      method: "GET",
      url: `/history/${gameSummary.id}?ownerKey=someone_else`,
    });
    expect(wrongOwner.statusCode).toBe(404);

    const missingOwner = await server.app.inject({ method: "GET", url: "/history" });
    expect(missingOwner.statusCode).toBe(400);

    const otherOwnerList = await server.app.inject({
      method: "GET",
      url: "/history?ownerKey=other_owner",
    });
    expect(otherOwnerList.json().games).toEqual([]);

    const unknownPlayer = await server.app.inject({
      method: "GET",
      url: "/history/player/ply_does_not_exist?ownerKey=owner_hist",
    });
    expect(unknownPlayer.statusCode).toBe(404);

    // No duplicate persistence if the host pokes end again
    host.emit(SOCKET_EVENTS.HOST_END);
    await sleep(80);
    const listAgain = await server.app.inject({
      method: "GET",
      url: "/history?ownerKey=owner_hist",
    });
    expect(listAgain.json().games).toHaveLength(1);
  });
});
