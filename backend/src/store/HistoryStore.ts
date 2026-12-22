import type {
  HistoryGameAnalytics,
  HistoryGameSummary,
  PlayerHistoryResponse,
} from "@quizblast/shared";
import { createHash } from "node:crypto";
import type { SaveGameInput } from "../history/analytics.js";

export interface PlayerHistoryAccess {
  ownerKey?: string;
  playerTokenHash?: string;
}

export function hashPlayerHistoryToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export interface HistoryStore {
  saveGame(input: SaveGameInput): Promise<string>;
  listGamesByOwner(ownerKey: string): Promise<HistoryGameSummary[]>;
  getGameAnalytics(gameId: string, ownerKey: string): Promise<HistoryGameAnalytics | undefined>;
  getPlayerHistory(
    playerId: string,
    access?: PlayerHistoryAccess,
  ): Promise<PlayerHistoryResponse | undefined>;
  /** Reassign history owned by `fromOwnerKey` to `toOwnerKey` (used when a guest signs in). */
  claimOwner(fromOwnerKey: string, toOwnerKey: string): Promise<number>;
}
