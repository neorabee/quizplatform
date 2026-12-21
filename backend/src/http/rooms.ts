import type { FastifyInstance } from "fastify";
import { RoomCheckPayloadSchema, type RoomCheckResult } from "@quizblast/shared";
import type { RoomStore } from "../store/RoomStore.js";

export async function registerRoomRoutes(
  app: FastifyInstance,
  roomStore: RoomStore,
): Promise<void> {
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
    const room = await roomStore.get(parsed.data.code);
    if (!room) {
      const result: RoomCheckResult = { exists: false };
      return reply.send(result);
    }
    const publicSettings = room.getPublicSettings();
    const result: RoomCheckResult = {
      exists: true,
      locked: room.locked,
      phase: room.phase,
      quizTitle: room.quiz.title,
      requiresPassword: publicSettings.hasPassword,
      isPublic: publicSettings.isPublic,
      playerCount: room.getPlayerCount(),
    };
    return reply.send(result);
  });
}
