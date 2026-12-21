import type {
  HistoryGameAnalytics,
  HistoryGameSummary,
  PlayerHistoryResponse,
} from "@quizblast/shared";
import type { SaveGameInput } from "../history/analytics.js";

export interface HistoryStore {
  saveGame(input: SaveGameInput): Promise<string>;
  listGamesByOwner(ownerKey: string): Promise<HistoryGameSummary[]>;
  getGameAnalytics(gameId: string, ownerKey: string): Promise<HistoryGameAnalytics | undefined>;
  getPlayerHistory(playerId: string): Promise<PlayerHistoryResponse | undefined>;
  /** Reassign history owned by `fromOwnerKey` to `toOwnerKey` (used when a guest signs in). */
  claimOwner(fromOwnerKey: string, toOwnerKey: string): Promise<number>;
}
