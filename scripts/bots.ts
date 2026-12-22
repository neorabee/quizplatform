#!/usr/bin/env tsx
/**
 * QuizMeUp Bot Simulator
 *
 * Modes:
 *   1) Join an existing room:
 *      pnpm bots -- --code 445927 --count 50 [--url http://localhost:4000]
 *
 *   2) Headless full-game demo (creates a demo gap quiz + host + room + bots):
 *      pnpm bots -- --demo --count 50 [--url http://localhost:4000]
 */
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

interface CliOptions {
  url: string;
  code: string | null;
  count: number;
  demo: boolean;
  namePrefix: string;
  answerMinDelayMs: number;
  answerMaxDelayMs: number;
  verbose: boolean;
}

function parseArgs(argv: string[]): CliOptions {
  const opts: CliOptions = {
    url: process.env.SERVER_URL ?? "http://localhost:4000",
    code: null,
    count: 10,
    demo: false,
    namePrefix: "Bot",
    answerMinDelayMs: 220,
    answerMaxDelayMs: 1800,
    verbose: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = argv[i + 1];
    if (arg === "--url" && next) {
      opts.url = next;
      i++;
    } else if (arg === "--code" && next) {
      opts.code = next.replace(/\D/g, "");
      i++;
    } else if (arg === "--count" && next) {
      opts.count = Math.max(1, Number(next) || 10);
      i++;
    } else if (arg === "--prefix" && next) {
      opts.namePrefix = next;
      i++;
    } else if (arg === "--answer-min" && next) {
      opts.answerMinDelayMs = Math.max(0, Number(next) || 0);
      i++;
    } else if (arg === "--answer-max" && next) {
      opts.answerMaxDelayMs = Math.max(0, Number(next) || 0);
      i++;
    } else if (arg === "--demo") {
      opts.demo = true;
    } else if (arg === "--verbose") {
      opts.verbose = true;
    }
  }

  return opts;
}

function randomChoiceForQuestion(q: QuestionShowPayload): number[] {
  const optionCount = q.options.length;
  if (q.type === "multi") {
    const picks: number[] = [];
    const pickCount = 1 + Math.floor(Math.random() * Math.min(2, optionCount));
    while (picks.length < pickCount) {
      const idx = Math.floor(Math.random() * optionCount);
      if (!picks.includes(idx)) picks.push(idx);
    }
    return picks.sort((a, b) => a - b);
  }
  return [Math.floor(Math.random() * optionCount)];
}

interface BotHandle {
  index: number;
  socket: Socket;
  playerId: string | null;
  disconnect: () => void;
}

function connectSocket(url: string): Socket {
  return io(url, {
    transports: ["websocket"],
    reconnection: true,
    timeout: 10_000,
  });
}

async function createDemoQuiz(url: string): Promise<Quiz> {
  const res = await fetch(`${url}/quizzes`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      ownerKey: "bot_demo_owner",
      title: "Bot Demo Blast",
      questions: [
        {
          type: "mcq",
          text: "Which planet has the most moons?",
          timeLimitS: 5,
          options: ["Earth", "Saturn", "Venus", "Mercury"],
          correct: [1],
        },
        {
          type: "mcq",
          text: "What is 7 × 8?",
          timeLimitS: 5,
          options: ["54", "56", "64", "48"],
          correct: [1],
        },
        {
          type: "multi",
          text: "Pick the prime numbers.",
          timeLimitS: 5,
          options: ["2", "4", "7", "9"],
          correct: [0, 2],
        },
        {
          type: "tf",
          text: "Sharks existed before trees.",
          timeLimitS: 5,
          options: ["True", "False"],
          correct: [0],
        },
        {
          type: "mcq",
          text: "How many sides does a hexagon have?",
          timeLimitS: 5,
          options: ["5", "6", "7", "8"],
          correct: [1],
        },
      ],
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Failed to create demo quiz (${res.status}): ${text}`);
  }
  return (await res.json()) as Quiz;
}

function createHostSocket(url: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const socket = connectSocket(url);
    const timer = setTimeout(() => reject(new Error("Host connect timeout")), 10_000);
    socket.on("connect", () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.on("connect_error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

function emitWithAck<T>(socket: Socket, event: string, payload: unknown): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Ack timeout for ${event}`)), 10_000);
    socket.emit(event, payload, (res: T) => {
      clearTimeout(timer);
      resolve(res);
    });
  });
}

async function startDemoRoom(url: string): Promise<{ code: string; quizTitle: string }> {
  const quiz = await createDemoQuiz(url);
  const host = await createHostSocket(url);
  const ack = await emitWithAck<RoomCreateAck>(host, SOCKET_EVENTS.ROOM_CREATE, {
    quizId: quiz.id,
    ownerKey: "bot_demo_owner",
    settings: { autoAdvance: false, showLeaderboardEachRound: true },
  });
  if (!ack.ok) {
    host.disconnect();
    throw new Error(`Room create failed: ${ack.error.message}`);
  }

  const code = ack.code;
  let started = false;
  let finished = false;
  let totalQuestions = quiz.questions.length;
  let questionFallbackTimer: ReturnType<typeof setTimeout> | null = null;

  const emitNextAfter = (delayMs: number) => {
    setTimeout(() => {
      if (!finished) host.emit(SOCKET_EVENTS.HOST_NEXT);
    }, delayMs);
  };

  host.on(SOCKET_EVENTS.ROOM_STATE, (snap: RoomStateSnapshot) => {
    if (snap.phase === "LOBBY" && !started) {
      started = true;
      setTimeout(() => host.emit(SOCKET_EVENTS.HOST_START), 350);
    }
  });

  host.on(SOCKET_EVENTS.GAME_COUNTDOWN, (payload: GameCountdownPayload) => {
    totalQuestions = payload.totalQuestions;
    // Fast-forward countdown into the question
    emitNextAfter(300);
  });

  host.on(SOCKET_EVENTS.QUESTION_SHOW, () => {
    if (questionFallbackTimer) clearTimeout(questionFallbackTimer);
    questionFallbackTimer = setTimeout(() => {
      questionFallbackTimer = null;
      if (!finished) host.emit(SOCKET_EVENTS.HOST_NEXT);
    }, 2300);
  });

  host.on(SOCKET_EVENTS.QUESTION_RESULT, (payload: QuestionResultPayload) => {
    if (questionFallbackTimer) {
      clearTimeout(questionFallbackTimer);
      questionFallbackTimer = null;
    }
    // RESULT -> LEADERBOARD (650ms), LEADERBOARD -> next COUNTDOWN/PODIUM (+1200ms)
    emitNextAfter(650);
    emitNextAfter(1850);
    if (payload.questionIndex >= totalQuestions - 1) {
      // PODIUM -> ENDED
      emitNextAfter(3200);
    }
  });

  host.on(SOCKET_EVENTS.GAME_ENDED, (payload: GameEndedPayload) => {
    if (finished) return;
    finished = true;
    if (questionFallbackTimer) clearTimeout(questionFallbackTimer);
    setTimeout(() => {
      console.log(
        `\n🎉 Demo game ended - ${payload.stats.totalPlayers} players, winner: ${
          payload.podium[0]?.name ?? "n/a"
        } (${payload.podium[0]?.score ?? 0} pts)`,
      );
      host.disconnect();
      setTimeout(() => process.exit(0), 400);
    }, 250);
  });

  process.on("SIGINT", () => {
    host.emit(SOCKET_EVENTS.HOST_END);
    host.disconnect();
    process.exit(0);
  });

  return { code, quizTitle: quiz.title };
}

function spawnBots(options: CliOptions, code: string): BotHandle[] {
  const handles: BotHandle[] = [];
  let completedBots = 0;

  for (let i = 0; i < options.count; i++) {
    const index = i + 1;
    const socket = connectSocket(options.url);
    const handle: BotHandle = {
      index,
      socket,
      playerId: null,
      disconnect: () => socket.disconnect(),
    };
    handles.push(handle);

    const name = `${options.namePrefix} ${index}`;
    const avatarSeed = `bottts:${name}-${index}`;
    const answeredQuestions = new Set<number>();

    socket.on("connect", async () => {
      try {
        const ack = await emitWithAck<RoomJoinAck>(socket, SOCKET_EVENTS.ROOM_JOIN, {
          code,
          name,
          avatarSeed,
          role: "player",
        });
        if (ack.ok) {
          handle.playerId = ack.playerId;
        } else {
          console.error(`[Bot ${index}] join failed: ${ack.error.message}`);
        }
      } catch (err) {
        console.error(`[Bot ${index}] join error:`, err);
      }
    });

    socket.on(SOCKET_EVENTS.QUESTION_SHOW, (question: QuestionShowPayload) => {
      if (answeredQuestions.has(question.index)) return;
      answeredQuestions.add(question.index);
      const maxDelay = Math.min(
        Math.max(options.answerMinDelayMs, options.answerMaxDelayMs),
        Math.max(100, question.timeLimitS * 1000 - 250),
      );
      const delay =
        options.answerMinDelayMs + Math.random() * Math.max(0, maxDelay - options.answerMinDelayMs);
      setTimeout(() => {
        if (!socket.connected) return;
        socket.emit(SOCKET_EVENTS.ANSWER_SUBMIT, {
          questionIndex: question.index,
          choice: randomChoiceForQuestion(question),
        });
      }, delay);
    });

    socket.on(SOCKET_EVENTS.ANSWER_ACK, (ack: AnswerAckPayload) => {
      if (options.verbose) {
        console.log(
          `[Bot ${index}] answer ack: ${ack.accepted ? "accepted" : `rejected (${ack.reason})`}`,
        );
      }
    });

    socket.on(SOCKET_EVENTS.GAME_ENDED, (payload: GameEndedPayload) => {
      completedBots += 1;
      const me = payload.leaderboard.find((p) => p.id === handle.playerId);
      if (options.verbose && me) {
        console.log(`[Bot ${index}] #${me.rank} ${me.name} - ${me.score} pts`);
      }
      if (completedBots === options.count) {
        console.log(
          `All ${options.count} bots finished. Podium: ${payload.podium
            .map((p) => `${p.place}. ${p.name} (${p.score})`)
            .join(", ")}`,
        );
        for (const h of handles) h.disconnect();
        setTimeout(() => process.exit(0), 250);
      }
    });

    socket.on(SOCKET_EVENTS.PLAYER_KICKED, () => {
      console.log(`[Bot ${index}] kicked from room`);
      socket.disconnect();
    });

    socket.on("connect_error", (err) => {
      if (options.verbose) {
        console.error(`[Bot ${index}] connect_error: ${err.message}`);
      }
    });
  }

  return handles;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));

  let targetCode = options.code;
  if (options.demo) {
    const { code, quizTitle } = await startDemoRoom(options.url);
    targetCode = code;
    console.log(`Created demo room "${quizTitle}" with code ${code}`);
  } else if (!targetCode) {
    console.error(
      "Usage: pnpm bots -- --code 123456 --count 50 [--url http://localhost:4000]\n" +
        "   or: pnpm bots -- --demo --count 50",
    );
    process.exit(1);
  }

  console.log(`Spawning ${options.count} bots to join room ${targetCode} at ${options.url}...`);
  spawnBots(options, targetCode);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
