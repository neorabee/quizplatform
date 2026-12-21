import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  HistoryGameAnalyticsSchema,
  HistoryGameListResponseSchema,
  PlayerHistoryResponseSchema,
} from "@quizblast/shared";
import type { HistoryStore } from "../store/HistoryStore.js";

const OwnerKeyQuerySchema = z.object({
  ownerKey: z.string().trim().min(4).max(128),
});

export async function registerHistoryRoutes(
  app: FastifyInstance,
  historyStore: HistoryStore,
): Promise<void> {
  app.get("/history", async (request, reply) => {
    const parsed = OwnerKeyQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      return reply.code(400).send({
        code: "owner_key_required",
        message: "ownerKey query parameter is required",
      });
    }
    const games = await historyStore.listGamesByOwner(parsed.data.ownerKey);
    return reply.send(HistoryGameListResponseSchema.parse({ games }));
  });

  // Static segment takes precedence over /history/:gameId
  app.get("/history/player/:playerId", async (request, reply) => {
    const params = request.params as { playerId?: string };
    if (!params.playerId) {
      return reply.code(400).send({
        code: "invalid_player_id",
        message: "playerId is required",
      });
    }
    const result = await historyStore.getPlayerHistory(params.playerId);
    if (!result) {
      return reply.code(404).send({
        code: "history_not_found",
        message: "No finished game found for that player.",
      });
    }
    return reply.send(PlayerHistoryResponseSchema.parse(result));
  });

  app.get("/history/:gameId", async (request, reply) => {
    const params = request.params as { gameId?: string };
    const parsed = OwnerKeyQuerySchema.safeParse(request.query);
    if (!params.gameId) {
      return reply.code(400).send({ code: "invalid_game_id", message: "gameId is required" });
    }
    if (!parsed.success) {
      return reply.code(400).send({
        code: "owner_key_required",
        message: "ownerKey query parameter is required",
      });
    }
    const analytics = await historyStore.getGameAnalytics(params.gameId, parsed.data.ownerKey);
    if (!analytics) {
      return reply.code(404).send({
        code: "history_not_found",
        message: "Game history not found.",
      });
    }
    return reply.send(HistoryGameAnalyticsSchema.parse(analytics));
  });
}
