import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import type { Pool } from "pg";
import {
  InvalidCredentialsError,
  type AuthStore,
} from "./store/AuthStore.js";
import {
  createDrizzleDb,
  createPostgresPool,
  ensurePostgresSchema,
  type DrizzleDb,
} from "./db/client.js";
import { sessions } from "./db/schema.js";
import {
  hashPlayerHistoryToken,
  type HistoryStore,
} from "./store/HistoryStore.js";
import { PostgresAuthStore } from "./store/PostgresAuthStore.js";
import { PostgresHistoryStore } from "./store/PostgresHistoryStore.js";
import { PostgresQuizStore } from "./store/PostgresQuizStore.js";
import type { QuizStore } from "./store/QuizStore.js";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;

describe.skipIf(!TEST_DATABASE_URL)("PostgreSQL integration stores", () => {
  let pool: Pool;
  let db: DrizzleDb;
  let quizStore: QuizStore;
  let authStore: AuthStore;
  let historyStore: HistoryStore;

  beforeAll(async () => {
    pool = createPostgresPool(TEST_DATABASE_URL as string);
    await ensurePostgresSchema(pool);
    db = createDrizzleDb(pool);
    quizStore = new PostgresQuizStore(db);
    authStore = new PostgresAuthStore(db);
    historyStore = new PostgresHistoryStore(db);
  });

  beforeEach(async () => {
    await pool.query(
      "TRUNCATE TABLE game_answers, game_players, games, questions, quiz_likes, quizzes, sessions, users CASCADE",
    );
  });

  afterAll(async () => {
    await pool.end();
  });

  it("re-runs the schema bootstrap idempotently", async () => {
    await expect(ensurePostgresSchema(pool)).resolves.toBeUndefined();
  });

  it("supports Postgres quiz CRUD, filters, public copies, views and likes", async () => {
    const created = await quizStore.create({
      ownerKey: "owner_pg",
      title: "Postgres Public Quiz",
      quizType: "speedrun",
      genre: "science",
      isPublic: true,
      questions: [
        {
          type: "mcq",
          text: "Which planet is closest to the Sun?",
          timeLimitS: 20,
          options: ["Mercury", "Venus", "Earth", "Mars"],
          correct: [0],
        },
        {
          type: "multi",
          text: "Pick the gas giants.",
          timeLimitS: 15,
          options: ["Jupiter", "Saturn", "Mars", "Venus"],
          correct: [0, 1],
        },
      ],
    });

    const listed = await quizStore.listByOwner("owner_pg");
    expect(listed).toHaveLength(1);
    expect(await quizStore.listPublic({ quizType: "speedrun", genre: "science" })).toHaveLength(1);
    expect(await quizStore.listPublic({ genre: "music" })).toHaveLength(0);

    expect(await quizStore.incrementView(created.id)).toBe(1);
    expect(await quizStore.incrementView(created.id)).toBe(2);
    expect(await quizStore.setLike(created.id, "liker_pg_a", true)).toEqual({
      liked: true,
      likeCount: 1,
    });
    expect(await quizStore.setLike(created.id, "liker_pg_a", true)).toEqual({
      liked: true,
      likeCount: 1,
    });
    expect(await quizStore.setLike(created.id, "liker_pg_b", true)).toEqual({
      liked: true,
      likeCount: 2,
    });
    expect(await quizStore.getLikedQuizIds("liker_pg_a", [created.id])).toEqual(
      new Set([created.id]),
    );
    expect(await quizStore.setLike(created.id, "liker_pg_a", false)).toEqual({
      liked: false,
      likeCount: 1,
    });

    const updated = await quizStore.update(created.id, "owner_pg", {
      title: "Renamed Postgres Quiz",
      questions: [
        {
          type: "tf",
          text: "The Sun is a star.",
          timeLimitS: 10,
          options: ["True", "False"],
          correct: [0],
        },
      ],
    });
    expect(updated?.title).toBe("Renamed Postgres Quiz");
    expect(updated?.questions).toHaveLength(1);
    expect(await quizStore.getForOwner(created.id, "someone_else")).toBeUndefined();

    const copy = await quizStore.duplicate(created.id, "owner_copy_pg", { allowPublic: true });
    expect(copy?.ownerKey).toBe("owner_copy_pg");
    expect(copy?.isPublic).toBe(false);

    expect(await quizStore.claimOwner("owner_pg", "owner_claimed_pg")).toBe(1);
    expect(await quizStore.listByOwner("owner_pg")).toHaveLength(0);
    expect(await quizStore.listByOwner("owner_claimed_pg")).toHaveLength(1);

    expect(await quizStore.delete(created.id, "owner_claimed_pg")).toBe(true);
    expect(await quizStore.get(created.id)).toBeUndefined();
  });

  it("supports Postgres password auth, session expiry and expired-session cleanup", async () => {
    const first = await authStore.signIn("Postgres Tester", "quizpass123");
    expect(first.token).toMatch(/^sess_/);
    expect(await authStore.getUserByUsername("postgres tester")).toMatchObject({
      id: first.user.id,
      username: "Postgres Tester",
    });
    expect(await authStore.getUserByToken(first.token)).toMatchObject({ id: first.user.id });

    await expect(authStore.signIn("Postgres Tester", "wrong-password")).rejects.toBeInstanceOf(
      InvalidCredentialsError,
    );
    const second = await authStore.signIn("postgres tester", "quizpass123");
    expect(second.user.id).toBe(first.user.id);

    await authStore.logout(second.token);
    expect(await authStore.getUserByToken(second.token)).toBeUndefined();

    await db
      .update(sessions)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(sessions.token, first.token));
    expect(await authStore.getUserByToken(first.token)).toBeUndefined();
    await authStore.cleanupExpiredSessions?.();
    expect(await db.select().from(sessions).where(eq(sessions.token, first.token))).toEqual([]);
  });

  it("snapshots history and question prompts independently of quiz edits/deletion", async () => {
    const quiz = await quizStore.create({
      ownerKey: "owner_hist_pg",
      title: "Snapshot Quiz",
      quizType: "trivia",
      genre: "general",
      isPublic: false,
      questions: [
        {
          type: "mcq",
          text: "Original Q1?",
          timeLimitS: 20,
          options: ["A", "B", "C", "D"],
          correct: [1],
        },
        {
          type: "mcq",
          text: "Original Q2?",
          timeLimitS: 20,
          options: ["A", "B", "C", "D"],
          correct: [2],
        },
      ],
    });
    const token = "rt_pg_player_history_token";
    await historyStore.saveGame({
      ownerKey: "owner_hist_pg",
      quizId: quiz.id,
      quizTitle: quiz.title,
      code: "444555",
      startedAt: 1_700_000_000_000,
      endedAt: 1_700_000_060_000,
      totalQuestions: 2,
      questionPrompts: ["Original Q1?", "Original Q2?"],
      players: [
        {
          id: "ply_pg_hist_1",
          name: "Ada",
          avatarSeed: "fun-emoji:Ada",
          finalScore: 975,
          finalRank: 1,
          historyTokenHash: hashPlayerHistoryToken(token),
        },
        {
          id: "ply_pg_hist_2",
          name: "Grace",
          avatarSeed: "bottts:Grace",
          finalScore: 0,
          finalRank: 2,
        },
      ],
      answers: [
        {
          playerId: "ply_pg_hist_1",
          questionIdx: 0,
          choice: [1],
          correct: true,
          responseMs: 1000,
          points: 975,
        },
        {
          playerId: "ply_pg_hist_1",
          questionIdx: 1,
          choice: [0],
          correct: false,
          responseMs: 1200,
          points: 0,
        },
        {
          playerId: "ply_pg_hist_2",
          questionIdx: 0,
          choice: [0],
          correct: false,
          responseMs: 900,
          points: 0,
        },
        {
          playerId: "ply_pg_hist_2",
          questionIdx: 1,
          choice: [],
          correct: false,
          responseMs: -1,
          points: 0,
        },
      ],
    });

    // Editing and then deleting the quiz must not mutate or cascade-delete history.
    await quizStore.update(quiz.id, "owner_hist_pg", {
      title: "Renamed After Game",
      questions: [
        {
          type: "mcq",
          text: "Edited Q1?",
          timeLimitS: 20,
          options: ["A", "B", "C", "D"],
          correct: [0],
        },
      ],
    });
    expect(await quizStore.delete(quiz.id, "owner_hist_pg")).toBe(true);

    const list = await historyStore.listGamesByOwner("owner_hist_pg");
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      quizTitle: "Snapshot Quiz",
      playerCount: 2,
      winnerName: "Ada",
      winningScore: 975,
    });

    const analytics = await historyStore.getGameAnalytics(list[0]!.id, "owner_hist_pg");
    expect(analytics?.hardestQuestions.map((q) => q.prompt).sort()).toEqual([
      "Original Q1?",
      "Original Q2?",
    ]);

    // Player history requires the player's token or the owning account key.
    expect(await historyStore.getPlayerHistory("ply_pg_hist_1")).toBeUndefined();
    expect(
      await historyStore.getPlayerHistory("ply_pg_hist_1", { ownerKey: "wrong_owner" }),
    ).toBeUndefined();
    expect(
      await historyStore.getPlayerHistory("ply_pg_hist_1", {
        playerTokenHash: hashPlayerHistoryToken("wrong-token"),
      }),
    ).toBeUndefined();

    const byToken = await historyStore.getPlayerHistory("ply_pg_hist_1", {
      playerTokenHash: hashPlayerHistoryToken(token),
    });
    expect(byToken?.game.quizTitle).toBe("Snapshot Quiz");
    expect(byToken?.player).toMatchObject({ name: "Ada", rank: 1, score: 975 });
    const byOwner = await historyStore.getPlayerHistory("ply_pg_hist_1", {
      ownerKey: "owner_hist_pg",
    });
    expect(byOwner?.game.id).toBe(byToken?.game.id);

    expect(await historyStore.claimOwner("owner_hist_pg", "owner_new_pg")).toBe(1);
    expect(await historyStore.listGamesByOwner("owner_hist_pg")).toHaveLength(0);
    expect(await historyStore.listGamesByOwner("owner_new_pg")).toHaveLength(1);
    expect(
      await historyStore.getGameAnalytics(list[0]!.id, "owner_hist_pg"),
    ).toBeUndefined();
    expect(await historyStore.getGameAnalytics(list[0]!.id, "owner_new_pg")).toBeDefined();
  });
});
