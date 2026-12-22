import type { FastifyInstance } from "fastify";
import {
  HistoryGameAnalyticsSchema,
  HistoryGameListResponseSchema,
  PlayerHistoryResponseSchema,
} from "@quizblast/shared";
import {
  OwnerKeySchema,
  resolveOwnerKey,
  resolveRequestAuth,
  userOwnerKey,
} from "./auth.js";
import type { AuthStore } from "../store/AuthStore.js";
import type { HistoryStore } from "../store/HistoryStore.js";
import { hashPlayerHistoryToken } from "../store/HistoryStore.js";

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

export async function registerHistoryRoutes(
  app: FastifyInstance,
  historyStore: HistoryStore,
  authStore: AuthStore,
): Promise<void> {
  app.get("/history", async (request, reply) => {
    const query = asRecord(request.query);
    const owner = await resolveOwnerKey(request, authStore, query.ownerKey);
    if (!owner.ok) {
      return reply.code(owner.status).send({ code: owner.code, message: owner.message });
    }
    const games = await historyStore.listGamesByOwner(owner.ownerKey);
    return reply.send(HistoryGameListResponseSchema.parse({ games }));
  });

  // Static segment takes precedence over /history/:gameId
  app.get("/history/player/:playerId", async (request, reply) => {
    const params = asRecord(request.params) as { playerId?: string };
    if (!params.playerId) {
      return reply.code(400).send({
        code: "invalid_player_id",
        message: "playerId is required",
      });
    }

    const auth = await resolveRequestAuth(request, authStore);
    if (!auth.ok) {
      return reply.code(auth.status).send({ code: auth.code, message: auth.message });
    }
    let ownerKey: string | undefined;
    if (auth.user) {
      ownerKey = userOwnerKey(auth.user.id);
    } else {
      const query = asRecord(request.query);
      const parsedOwner = OwnerKeySchema.safeParse(query.ownerKey);
      if (parsedOwner.success) ownerKey = parsedOwner.data;
    }

    const rawHeader = request.headers["x-player-token"];
    const rawToken = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
    const playerToken = typeof rawToken === "string" ? rawToken.trim() : "";
    if (!ownerKey && playerToken.length === 0) {
      return reply.code(401).send({
        code: "auth_required",
        message: "Sign in, provide your host ownerKey, or provide your player token.",
      });
    }

    const access = {
      ownerKey,
      playerTokenHash: playerToken ? hashPlayerHistoryToken(playerToken) : undefined,
    };
    const result = await historyStore.getPlayerHistory(params.playerId, access);
    if (!result) {
      return reply.code(404).send({
        code: "history_not_found",
        message: "No finished game found for that player.",
      });
    }
    return reply.send(PlayerHistoryResponseSchema.parse(result));
  });

  app.get("/history/:gameId", async (request, reply) => {
    const params = asRecord(request.params) as { gameId?: string };
    if (!params.gameId) {
      return reply.code(400).send({ code: "invalid_game_id", message: "gameId is required" });
    }
    const query = asRecord(request.query);
    const owner = await resolveOwnerKey(request, authStore, query.ownerKey);
    if (!owner.ok) {
      return reply.code(owner.status).send({ code: owner.code, message: owner.message });
    }
    const analytics = await historyStore.getGameAnalytics(params.gameId, owner.ownerKey);
    if (!analytics) {
      return reply.code(404).send({
        code: "history_not_found",
        message: "Game history not found.",
      });
    }
    return reply.send(HistoryGameAnalyticsSchema.parse(analytics));
  });
}
