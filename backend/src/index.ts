import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Fastify from "fastify";
import cors from "@fastify/cors";
import Redis from "ioredis";
import type { Pool } from "pg";

// Load a local .env file when present (repo root or backend cwd); real env vars win.
try {
  const processWithEnvFile = process as NodeJS.Process & {
    loadEnvFile?: (envPath?: string) => void;
  };
  if (typeof processWithEnvFile.loadEnvFile === "function") {
    const candidates = [
      fileURLToPath(new URL("../../.env", import.meta.url)),
      path.resolve(process.cwd(), "../.env"),
      path.resolve(process.cwd(), ".env"),
    ];
    for (const candidate of candidates) {
      if (existsSync(candidate)) {
        processWithEnvFile.loadEnvFile(candidate);
        break;
      }
    }
  }
} catch {
  // Ignore malformed or missing local .env files
}
import { createAdapter } from "@socket.io/redis-adapter";
import { registerAuthRoutes } from "./http/auth.js";
import { registerHealthRoutes } from "./http/health.js";
import { registerHistoryRoutes } from "./http/history.js";
import { isOriginAllowed, parseAllowedOrigins } from "./http/origin.js";
import { registerQuizRoutes } from "./http/quizzes.js";
import { registerRoomRoutes } from "./http/rooms.js";
import { registerUploadRoutes } from "./http/uploads.js";
import { attachSocketServer } from "./socket.js";
import type { AuthStore } from "./store/AuthStore.js";
import { MemoryAuthStore } from "./store/MemoryAuthStore.js";
import { MemoryHistoryStore } from "./store/MemoryHistoryStore.js";
import { MemoryQuizStore } from "./store/MemoryQuizStore.js";
import { MemoryStore } from "./store/MemoryStore.js";
import { PostgresAuthStore } from "./store/PostgresAuthStore.js";
import { PostgresHistoryStore } from "./store/PostgresHistoryStore.js";
import { PostgresQuizStore } from "./store/PostgresQuizStore.js";
import { RedisStore } from "./store/RedisStore.js";
import { RoomOwnerLock } from "./store/RoomOwnerLock.js";
import type { RedisLike } from "./store/redisClient.js";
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
  authStore?: AuthStore;
  logger?: boolean;
  gcIntervalMs?: number;
  uploadsDir?: string;
}

export async function buildServer(options: BuildServerOptions = {}) {
  const app = Fastify({
    logger: options.logger ?? process.env.NODE_ENV !== "test",
  });

  const configuredOrigins = parseAllowedOrigins(process.env.CORS_ORIGIN);
  const allowedOrigins =
    configuredOrigins.length > 0
      ? configuredOrigins
      : ["http://localhost:3000", "http://127.0.0.1:3000"];
  const checkOrigin = (origin: string | undefined): boolean =>
    isOriginAllowed(origin, allowedOrigins);

  await app.register(cors, {
    origin: (origin, callback) => {
      callback(null, checkOrigin(origin));
    },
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
          "DATABASE_URL not set — using in-memory quiz, auth & history stores (data resets on restart).",
        );
      }
    }
  }

  const historyStore: HistoryStore =
    options.historyStore ?? (db ? new PostgresHistoryStore(db) : new MemoryHistoryStore());
  const authStore: AuthStore =
    options.authStore ?? (db ? new PostgresAuthStore(db) : new MemoryAuthStore());

  // Optional Redis-backed room store, Socket.IO adapter and room-owner lock (§7.9)
  const redisUrl = process.env.REDIS_URL;
  let storeRedis: Redis | undefined;
  let pubRedis: Redis | undefined;
  let subRedis: Redis | undefined;
  let ownerLock: RoomOwnerLock | undefined;
  if (redisUrl) {
    storeRedis = new Redis(redisUrl, { maxRetriesPerRequest: 3 });
    storeRedis.on("error", (err) => {
      if (options.logger !== false) app.log.error({ err }, "Redis store connection error");
    });
    pubRedis = storeRedis.duplicate();
    subRedis = storeRedis.duplicate();
    pubRedis.on("error", (err) => {
      if (options.logger !== false) app.log.error({ err }, "Redis pub connection error");
    });
    subRedis.on("error", (err) => {
      if (options.logger !== false) app.log.error({ err }, "Redis sub connection error");
    });
    const instanceId =
      process.env.INSTANCE_ID ??
      `instance_${process.pid}_${Math.random().toString(36).slice(2, 8)}`;
    ownerLock = new RoomOwnerLock(storeRedis as unknown as RedisLike, instanceId);
  }

  const roomStore: RoomStore =
    options.roomStore ??
    (storeRedis ? new RedisStore(storeRedis as unknown as RedisLike) : new MemoryStore());

  await registerHealthRoutes(app);
  await registerUploadRoutes(app, options.uploadsDir);
  await registerAuthRoutes(app, authStore, quizStore, historyStore);
  await registerQuizRoutes(app, quizStore, authStore);
  await registerRoomRoutes(app, roomStore);
  await registerHistoryRoutes(app, historyStore, authStore);

  await app.ready();
  const io = attachSocketServer(app.server, checkOrigin, {
    quizStore,
    roomStore,
    historyStore,
    ownerLock,
  });
  if (pubRedis && subRedis) {
    io.adapter(createAdapter(pubRedis, subRedis));
  }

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
    await Promise.allSettled([storeRedis?.quit(), pubRedis?.quit(), subRedis?.quit()]);
    if (pool) {
      await pool.end();
    }
  });

  return { app, io, quizStore, roomStore, historyStore, authStore };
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
