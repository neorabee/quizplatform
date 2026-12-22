import { randomUUID } from "node:crypto";
import type {
  HistoryGameAnalytics,
  HistoryGameSummary,
  PlayerHistoryResponse,
} from "@quizblast/shared";
import {
  buildGameSummary,
  computeGameAnalytics,
  type HistoryGameRecord,
  type SaveGameInput,
} from "../history/analytics.js";
import type { HistoryStore, PlayerHistoryAccess } from "./HistoryStore.js";

export class MemoryHistoryStore implements HistoryStore {
  private records = new Map<string, HistoryGameRecord>();

  async saveGame(input: SaveGameInput): Promise<string> {
    const gameId = `game_${randomUUID()}`;
    const record: HistoryGameRecord = {
      ...input,
      gameId,
      players: input.players.map((p) => ({ ...p })),
      answers: input.answers.map((a) => ({ ...a, choice: [...a.choice] })),
      questionPrompts: [...input.questionPrompts],
    };
    this.records.set(gameId, record);
    return gameId;
  }

  async listGamesByOwner(ownerKey: string): Promise<HistoryGameSummary[]> {
    return Array.from(this.records.values())
      .filter((record) => record.ownerKey === ownerKey)
      .map((record) => buildGameSummary(record))
      .sort((a, b) => b.endedAt - a.endedAt);
  }

  async getGameAnalytics(
    gameId: string,
    ownerKey: string,
  ): Promise<HistoryGameAnalytics | undefined> {
    const record = this.records.get(gameId);
    if (!record || record.ownerKey !== ownerKey) return undefined;
    return computeGameAnalytics(record);
  }

  async getPlayerHistory(
    playerId: string,
    access: PlayerHistoryAccess = {},
  ): Promise<PlayerHistoryResponse | undefined> {
    for (const record of this.records.values()) {
      const playerRecord = record.players.find((p) => p.id === playerId);
      if (!playerRecord) continue;
      const ownerAllowed = Boolean(access.ownerKey && record.ownerKey === access.ownerKey);
      const tokenAllowed = Boolean(
        access.playerTokenHash &&
          playerRecord.historyTokenHash &&
          playerRecord.historyTokenHash === access.playerTokenHash,
      );
      if (!ownerAllowed && !tokenAllowed) return undefined;
      const analytics = computeGameAnalytics(record);
      const player = analytics.players.find((p) => p.playerId === playerId);
      if (!player) continue;
      return {
        game: analytics.game,
        player,
        hardestQuestions: analytics.hardestQuestions,
      };
    }
    return undefined;
  }

  async claimOwner(fromOwnerKey: string, toOwnerKey: string): Promise<number> {
    if (fromOwnerKey === toOwnerKey) return 0;
    let moved = 0;
    for (const [gameId, record] of this.records) {
      if (record.ownerKey !== fromOwnerKey) continue;
      this.records.set(gameId, { ...record, ownerKey: toOwnerKey });
      moved += 1;
    }
    return moved;
  }
}
