import Fastify from "fastify";
import cors from "@fastify/cors";
import type { Pool } from "pg";
import { registerHealthRoutes } from "./http/health.js";
import { registerHistoryRoutes } from "./http/history.js";
import { registerQuizRoutes } from "./http/quizzes.js";
import { registerRoomRoutes } from "./http/rooms.js";
import { registerUploadRoutes } from "./http/uploads.js";
import { attachSocketServer } from "./socket.js";
import { MemoryHistoryStore } from "./store/MemoryHistoryStore.js";
import { MemoryQuizStore } from "./store/MemoryQuizStore.js";
import { MemoryStore } from "./store/MemoryStore.js";
import { PostgresHistoryStore } from "./store/PostgresHistoryStore.js";
import { PostgresQuizStore } from "./store/PostgresQuizStore.js";
import {
  createDrizzleDb,
  createPostgresPool,
  ensurePostgresSchema,
  type DrizzleDb,
} from "./db/client.js";
import type { HistoryStore } from "./store/HistoryStore.js";
import type { QuizStore } from "./store/QuizStore.js";
import type { RoomStore } from "./store/RoomStore.js";

export interface BuildServerOptions {
  quizStore?: QuizStore;
  roomStore?: RoomStore;
  historyStore?: HistoryStore;
  logger?: boolean;
  gcIntervalMs?: number;
  uploadsDir?: string;
}

export async function buildServer(options: BuildServerOptions = {}) {
  const app = Fastify({
    logger: options.logger ?? process.env.NODE_ENV !== "test",
  });

  const allowedOrigins = process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(",").map((s) => s.trim())
    : ["http://localhost:3000", "http://127.0.0.1:3000"];

  await app.register(cors, {
    origin: allowedOrigins,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  });

  let pool: Pool | undefined;
  let db: DrizzleDb | undefined;
  if (process.env.DATABASE_URL) {
    pool = createPostgresPool(process.env.DATABASE_URL);
    await ensurePostgresSchema(pool);
    db = createDrizzleDb(pool);
  }

  let quizStore = options.quizStore;
  if (!quizStore) {
    if (db) {
      quizStore = new PostgresQuizStore(db);
    } else {
      quizStore = new MemoryQuizStore();
      if (options.logger !== false) {
        app.log.warn(
          "DATABASE_URL not set — using in-memory quiz & history stores (data resets on restart).",
        );
      }
    }
  }

  const roomStore = options.roomStore ?? new MemoryStore();
  const historyStore: HistoryStore =
    options.historyStore ?? (db ? new PostgresHistoryStore(db) : new MemoryHistoryStore());

  await registerHealthRoutes(app);
  await registerUploadRoutes(app, options.uploadsDir);
  await registerQuizRoutes(app, quizStore);
  await registerRoomRoutes(app, roomStore);
  await registerHistoryRoutes(app, historyStore);

  await app.ready();
  const io = attachSocketServer(app.server, allowedOrigins, {
    quizStore,
    roomStore,
    historyStore,
  });

  const gcIntervalMs = options.gcIntervalMs ?? 60_000;
  const gcTimer =
    gcIntervalMs > 0
      ? setInterval(() => {
          void roomStore.gc();
        }, gcIntervalMs)
      : undefined;
  gcTimer?.unref?.();

  app.addHook("onClose", async () => {
    if (gcTimer) {
      clearInterval(gcTimer);
    }
    await io.close();
    if (pool) {
      await pool.end();
    }
  });

  return { app, io, quizStore, roomStore };
}

async function start() {
  const port = Number(process.env.PORT ?? 4000);
  const host = process.env.HOST ?? "0.0.0.0";
  const { app } = await buildServer();

  try {
    await app.listen({ port, host });
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

const isDirectRun =
  process.argv[1] !== undefined &&
  (process.argv[1].endsWith("/src/index.ts") || process.argv[1].endsWith("/dist/index.js"));

if (isDirectRun) {
  void start();
}
