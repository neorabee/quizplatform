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
}
