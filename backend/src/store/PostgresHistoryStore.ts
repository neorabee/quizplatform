import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import type {
  HistoryGameAnalytics,
  HistoryGameSummary,
  PlayerHistoryResponse,
} from "@quizblast/shared";
import type { DrizzleDb } from "../db/client.js";
import { gameAnswers, gamePlayers, games, questions, quizzes } from "../db/schema.js";
import {
  buildGameSummary,
  computeGameAnalytics,
  type HistoryGameAnswerInput,
  type HistoryGamePlayerInput,
  type HistoryGameRecord,
  type SaveGameInput,
} from "../history/analytics.js";
import type { HistoryStore } from "./HistoryStore.js";

export class PostgresHistoryStore implements HistoryStore {
  constructor(private readonly db: DrizzleDb) {}

  async saveGame(input: SaveGameInput): Promise<string> {
    const gameId = `game_${randomUUID()}`;

    await this.db.transaction(async (tx) => {
      await tx.insert(games).values({
        id: gameId,
        quizId: input.quizId,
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

  private async loadRecord(gameRow: {
    id: string;
    quizId: string;
    quizTitle: string;
    ownerKey: string;
    code: string;
    startedAt: Date;
    endedAt: Date | null;
    totalQuestions: number;
  }): Promise<HistoryGameRecord> {
    const playerRows = await this.db
      .select()
      .from(gamePlayers)
      .where(eq(gamePlayers.gameId, gameRow.id));

    const answerRows = await this.db
      .select()
      .from(gameAnswers)
      .where(eq(gameAnswers.gameId, gameRow.id));

    const promptRows = await this.db
      .select({ position: questions.position, text: questions.text })
      .from(questions)
      .where(eq(questions.quizId, gameRow.quizId))
      .orderBy(asc(questions.position));

    const questionPrompts = promptRows.map((row) => row.text);

    return {
      gameId: gameRow.id,
      ownerKey: gameRow.ownerKey,
      quizId: gameRow.quizId,
      quizTitle: gameRow.quizTitle,
      code: gameRow.code,
      startedAt: gameRow.startedAt.getTime(),
      endedAt: (gameRow.endedAt ?? gameRow.startedAt).getTime(),
      totalQuestions: gameRow.totalQuestions,
      questionPrompts,
      players: playerRows.map((p) => ({
        id: p.id,
        name: p.name,
        avatarSeed: p.avatarSeed,
        finalScore: p.finalScore,
        finalRank: p.finalRank,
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
        quizTitle: quizzes.title,
        ownerKey: quizzes.ownerKey,
        code: games.code,
        startedAt: games.startedAt,
        endedAt: games.endedAt,
        totalQuestions: games.totalQuestions,
      })
      .from(games)
      .innerJoin(quizzes, eq(games.quizId, quizzes.id))
      .where(eq(quizzes.ownerKey, ownerKey))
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
      list.push(p);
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
        questionPrompts: [],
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
        quizTitle: quizzes.title,
        ownerKey: quizzes.ownerKey,
        code: games.code,
        startedAt: games.startedAt,
        endedAt: games.endedAt,
        totalQuestions: games.totalQuestions,
      })
      .from(games)
      .innerJoin(quizzes, eq(games.quizId, quizzes.id))
      .where(and(eq(games.id, gameId), eq(quizzes.ownerKey, ownerKey)))
      .limit(1);

    if (!gameRow) return undefined;
    const record = await this.loadRecord(gameRow);
    return computeGameAnalytics(record);
  }

  async getPlayerHistory(playerId: string): Promise<PlayerHistoryResponse | undefined> {
    const [playerRow] = await this.db
      .select({
        id: games.id,
        quizId: games.quizId,
        quizTitle: quizzes.title,
        ownerKey: quizzes.ownerKey,
        code: games.code,
        startedAt: games.startedAt,
        endedAt: games.endedAt,
        totalQuestions: games.totalQuestions,
      })
      .from(gamePlayers)
      .innerJoin(games, eq(gamePlayers.gameId, games.id))
      .innerJoin(quizzes, eq(games.quizId, quizzes.id))
      .where(eq(gamePlayers.id, playerId))
      .limit(1);

    if (!playerRow) return undefined;
    const record = await this.loadRecord(playerRow);
    const analytics = computeGameAnalytics(record);
    const player = analytics.players.find((p) => p.playerId === playerId);
    if (!player) return undefined;
    return { game: analytics.game, player, hardestQuestions: analytics.hardestQuestions };
  }

  async claimOwner(_fromOwnerKey: string, _toOwnerKey: string): Promise<number> {
    // History ownership is derived by joining games -> quizzes, and the quiz
    // store already reassigns quiz owners, so there is nothing to update here.
    return 0;
  }
}
