import Fastify from "fastify";
import cors from "@fastify/cors";
import { registerHealthRoutes } from "./http/health.js";
import { attachSocketServer } from "./socket.js";

export async function buildServer() {
  const app = Fastify({
    logger: process.env.NODE_ENV !== "test",
  });

  const allowedOrigins = process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(",").map((s) => s.trim())
    : ["http://localhost:3000", "http://127.0.0.1:3000"];

  await app.register(cors, {
    origin: allowedOrigins,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  });

  await registerHealthRoutes(app);

  await app.ready();
  const io = attachSocketServer(app.server, allowedOrigins);

  app.addHook("onClose", async () => {
    await io.close();
  });

  return { app, io };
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
