import type { FastifyInstance } from "fastify";
import { RoomCheckPayloadSchema, type RoomCheckResult } from "@quizblast/shared";
import type { RoomStore } from "../store/RoomStore.js";
import { TokenBucketLimiter, retryAfterSeconds } from "../rateLimit.js";

export async function registerRoomRoutes(
  app: FastifyInstance,
  roomStore: RoomStore,
): Promise<void> {
  const checkLimiter = new TokenBucketLimiter({
    capacity: 60,
    refillPerSecond: 1,
  });

  app.get("/rooms/public", async (_request, reply) => {
    const rooms = await roomStore.listPublicRooms();
    return reply.send({ rooms });
  });

  app.get("/rooms/:code/check", async (request, reply) => {
    const params = request.params as { code?: string };
    const parsed = RoomCheckPayloadSchema.safeParse({ code: params.code });
    if (!parsed.success) {
      return reply.code(400).send({
        code: "invalid_room_code",
        message: "Room codes are 6 digits.",
      });
    }
    const ip = request.ip || request.socket.remoteAddress || "unknown";
    const decision = checkLimiter.consume(`room-check:${ip}`);
    if (!decision.allowed) {
      return reply
        .header("Retry-After", String(retryAfterSeconds(decision.retryAfterMs)))
        .code(429)
        .send({
          code: "rate_limited",
          message: "Too many room code checks. Wait a moment and try again.",
        });
    }
    const room = await roomStore.get(parsed.data.code);
    if (!room) {
      const result: RoomCheckResult = { exists: false };
      return reply.send(result);
    }
    const publicSettings = room.getPublicSettings();
    if (!publicSettings.isPublic) {
      // Private rooms only expose what the join form needs; no title, phase or counts.
      const result: RoomCheckResult = {
        exists: true,
        locked: room.locked,
        requiresPassword: publicSettings.hasPassword,
        isPublic: false,
      };
      return reply.send(result);
    }
    const result: RoomCheckResult = {
      exists: true,
      locked: room.locked,
      phase: room.phase,
      quizTitle: room.quiz.title,
      requiresPassword: publicSettings.hasPassword,
      isPublic: true,
      playerCount: room.getPlayerCount(),
    };
    return reply.send(result);
  });
}
