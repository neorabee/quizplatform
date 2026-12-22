import { randomUUID } from "node:crypto";
import { and, desc, eq, inArray } from "drizzle-orm";
import type {
  HistoryGameAnalytics,
  HistoryGameSummary,
  PlayerHistoryResponse,
} from "@quizblast/shared";
import type { DrizzleDb } from "../db/client.js";
import { gameAnswers, gamePlayers, games } from "../db/schema.js";
import {
  buildGameSummary,
  computeGameAnalytics,
  type HistoryGameAnswerInput,
  type HistoryGamePlayerInput,
  type HistoryGameRecord,
  type SaveGameInput,
} from "../history/analytics.js";
import type { HistoryStore, PlayerHistoryAccess } from "./HistoryStore.js";

interface StoredGameRow {
  id: string;
  quizId: string;
  ownerKey: string;
  quizTitle: string;
  questionPrompts: string[];
  code: string;
  startedAt: Date;
  endedAt: Date | null;
  totalQuestions: number;
}

export class PostgresHistoryStore implements HistoryStore {
  constructor(private readonly db: DrizzleDb) {}

  async saveGame(input: SaveGameInput): Promise<string> {
    const gameId = `game_${randomUUID()}`;

    await this.db.transaction(async (tx) => {
      await tx.insert(games).values({
        id: gameId,
        quizId: input.quizId,
        ownerKey: input.ownerKey,
        quizTitle: input.quizTitle,
        questionPrompts: [...input.questionPrompts],
        code: input.code,
        totalQuestions: input.totalQuestions,
        startedAt: new Date(input.startedAt),
        endedAt: new Date(input.endedAt),
      });

      if (input.players.length > 0) {
        await tx.insert(gamePlayers).values(
          input.players.map((player) => ({
            id: player.id,
            gameId,
            name: player.name,
            avatarSeed: player.avatarSeed,
            finalScore: player.finalScore,
            finalRank: player.finalRank,
            historyTokenHash: player.historyTokenHash ?? null,
          })),
        );
      }

      if (input.answers.length > 0) {
        await tx.insert(gameAnswers).values(
          input.answers.map((answer) => ({
            gameId,
            playerId: answer.playerId,
            questionIdx: answer.questionIdx,
            choice: answer.choice,
            correct: answer.correct,
            responseMs: answer.responseMs,
            points: answer.points,
          })),
        );
      }
    });

    return gameId;
  }

  private async loadRecord(gameRow: StoredGameRow): Promise<HistoryGameRecord> {
    const playerRows = await this.db
      .select()
      .from(gamePlayers)
      .where(eq(gamePlayers.gameId, gameRow.id));

    const answerRows = await this.db
      .select()
      .from(gameAnswers)
      .where(eq(gameAnswers.gameId, gameRow.id));

    return {
      gameId: gameRow.id,
      ownerKey: gameRow.ownerKey,
      quizId: gameRow.quizId,
      quizTitle: gameRow.quizTitle,
      code: gameRow.code,
      startedAt: gameRow.startedAt.getTime(),
      endedAt: (gameRow.endedAt ?? gameRow.startedAt).getTime(),
      totalQuestions: gameRow.totalQuestions,
      questionPrompts: [...gameRow.questionPrompts],
      players: playerRows.map((p) => ({
        id: p.id,
        name: p.name,
        avatarSeed: p.avatarSeed,
        finalScore: p.finalScore,
        finalRank: p.finalRank,
        historyTokenHash: p.historyTokenHash ?? undefined,
      })),
      answers: answerRows.map((a) => ({
        playerId: a.playerId,
        questionIdx: a.questionIdx,
        choice: a.choice,
        correct: a.correct,
        responseMs: a.responseMs,
        points: a.points,
      })),
    };
  }

  async listGamesByOwner(ownerKey: string): Promise<HistoryGameSummary[]> {
    const gameRows = await this.db
      .select({
        id: games.id,
        quizId: games.quizId,
        ownerKey: games.ownerKey,
        quizTitle: games.quizTitle,
        questionPrompts: games.questionPrompts,
        code: games.code,
        startedAt: games.startedAt,
        endedAt: games.endedAt,
        totalQuestions: games.totalQuestions,
      })
      .from(games)
      .where(eq(games.ownerKey, ownerKey))
      .orderBy(desc(games.endedAt));

    if (gameRows.length === 0) return [];

    const gameIds = gameRows.map((g) => g.id);
    const playerRows = await this.db
      .select()
      .from(gamePlayers)
      .where(inArray(gamePlayers.gameId, gameIds));
    const answerRows = await this.db
      .select()
      .from(gameAnswers)
      .where(inArray(gameAnswers.gameId, gameIds));

    const playersByGame = new Map<string, HistoryGamePlayerInput[]>();
    for (const p of playerRows) {
      const list = playersByGame.get(p.gameId) ?? [];
      list.push({
        id: p.id,
        name: p.name,
        avatarSeed: p.avatarSeed,
        finalScore: p.finalScore,
        finalRank: p.finalRank,
        historyTokenHash: p.historyTokenHash ?? undefined,
      });
      playersByGame.set(p.gameId, list);
    }
    const answersByGame = new Map<string, HistoryGameAnswerInput[]>();
    for (const a of answerRows) {
      const list = answersByGame.get(a.gameId) ?? [];
      list.push(a);
      answersByGame.set(a.gameId, list);
    }

    return gameRows.map((row) => {
      const record: HistoryGameRecord = {
        gameId: row.id,
        ownerKey: row.ownerKey,
        quizId: row.quizId,
        quizTitle: row.quizTitle,
        code: row.code,
        startedAt: row.startedAt.getTime(),
        endedAt: (row.endedAt ?? row.startedAt).getTime(),
        totalQuestions: row.totalQuestions,
        questionPrompts: row.questionPrompts,
        players: playersByGame.get(row.id) ?? [],
        answers: answersByGame.get(row.id) ?? [],
      };
      return buildGameSummary(record);
    });
  }

  async getGameAnalytics(
    gameId: string,
    ownerKey: string,
  ): Promise<HistoryGameAnalytics | undefined> {
    const [gameRow] = await this.db
      .select({
        id: games.id,
        quizId: games.quizId,
        ownerKey: games.ownerKey,
        quizTitle: games.quizTitle,
        questionPrompts: games.questionPrompts,
        code: games.code,
        startedAt: games.startedAt,
        endedAt: games.endedAt,
        totalQuestions: games.totalQuestions,
      })
      .from(games)
      .where(and(eq(games.id, gameId), eq(games.ownerKey, ownerKey)))
      .limit(1);

    if (!gameRow) return undefined;
    const record = await this.loadRecord(gameRow);
    return computeGameAnalytics(record);
  }

  async getPlayerHistory(
    playerId: string,
    access: PlayerHistoryAccess = {},
  ): Promise<PlayerHistoryResponse | undefined> {
    const [row] = await this.db
      .select({
        id: games.id,
        quizId: games.quizId,
        ownerKey: games.ownerKey,
        quizTitle: games.quizTitle,
        questionPrompts: games.questionPrompts,
        code: games.code,
        startedAt: games.startedAt,
        endedAt: games.endedAt,
        totalQuestions: games.totalQuestions,
        historyTokenHash: gamePlayers.historyTokenHash,
      })
      .from(gamePlayers)
      .innerJoin(games, eq(gamePlayers.gameId, games.id))
      .where(eq(gamePlayers.id, playerId))
      .limit(1);

    if (!row) return undefined;
    const ownerAllowed = Boolean(access.ownerKey && row.ownerKey === access.ownerKey);
    const tokenAllowed = Boolean(
      access.playerTokenHash &&
        row.historyTokenHash &&
        row.historyTokenHash === access.playerTokenHash,
    );
    if (!ownerAllowed && !tokenAllowed) return undefined;

    const record = await this.loadRecord(row);
    const analytics = computeGameAnalytics(record);
    const player = analytics.players.find((p) => p.playerId === playerId);
    if (!player) return undefined;
    return { game: analytics.game, player, hardestQuestions: analytics.hardestQuestions };
  }

  async claimOwner(fromOwnerKey: string, toOwnerKey: string): Promise<number> {
    if (fromOwnerKey === toOwnerKey) return 0;
    const rows = await this.db
      .update(games)
      .set({ ownerKey: toOwnerKey })
      .where(eq(games.ownerKey, fromOwnerKey))
      .returning({ id: games.id });
    return rows.length;
  }
}
