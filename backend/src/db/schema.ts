import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  username: text("username").notNull(),
  usernameKey: text("username_key").notNull().unique(),
  passwordHash: text("password_hash"),
  isAdmin: boolean("is_admin").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = pgTable(
  "sessions",
  {
    token: text("token").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (table) => [index("sessions_expires_at_idx").on(table.expiresAt)],
);

export const quizzes = pgTable("quizzes", {
  id: text("id").primaryKey(),
  ownerKey: text("owner_key").notNull(),
  title: text("title").notNull(),
  quizType: text("quiz_type").notNull().default("trivia"),
  genre: text("genre").notNull().default("general"),
  isPublic: boolean("is_public").notNull().default(false),
  viewCount: integer("view_count").notNull().default(0),
  likeCount: integer("like_count").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const quizLikes = pgTable(
  "quiz_likes",
  {
    quizId: text("quiz_id")
      .notNull()
      .references(() => quizzes.id, { onDelete: "cascade" }),
    likerKey: text("liker_key").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.quizId, table.likerKey] }),
    index("quiz_likes_liker_key_idx").on(table.likerKey),
  ],
);

export const questions = pgTable("questions", {
  id: text("id").primaryKey(),
  quizId: text("quiz_id")
    .notNull()
    .references(() => quizzes.id, { onDelete: "cascade" }),
  position: integer("position").notNull(),
  type: text("type").notNull().default("mcq"),
  text: text("text").notNull(),
  imageUrl: text("image_url"),
  timeLimitS: integer("time_limit_s").notNull().default(20),
  options: jsonb("options").$type<string[]>().notNull(),
  correct: jsonb("correct").$type<number[]>().notNull(),
});

export const games = pgTable(
  "games",
  {
    id: text("id").primaryKey(),
    quizId: text("quiz_id").notNull(),
    ownerKey: text("owner_key").notNull(),
    quizTitle: text("quiz_title").notNull(),
    questionPrompts: jsonb("question_prompts").$type<string[]>().notNull(),
    code: text("code").notNull(),
    totalQuestions: integer("total_questions").notNull().default(0),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
  },
  (table) => [index("games_owner_key_idx").on(table.ownerKey)],
);

export const gamePlayers = pgTable("game_players", {
  id: text("id").primaryKey(),
  gameId: text("game_id")
    .notNull()
    .references(() => games.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  avatarSeed: text("avatar_seed").notNull().default("fun-emoji:player"),
  finalScore: integer("final_score").notNull().default(0),
  finalRank: integer("final_rank").notNull().default(1),
  historyTokenHash: text("history_token_hash"),
});

export const gameAnswers = pgTable(
  "game_answers",
  {
    gameId: text("game_id")
      .notNull()
      .references(() => games.id, { onDelete: "cascade" }),
    playerId: text("player_id")
      .notNull()
      .references(() => gamePlayers.id, { onDelete: "cascade" }),
    questionIdx: integer("question_idx").notNull(),
    choice: jsonb("choice").$type<number[]>().notNull(),
    correct: boolean("correct").notNull(),
    responseMs: integer("response_ms").notNull(),
    points: integer("points").notNull(),
  },
  (table) => [primaryKey({ columns: [table.gameId, table.playerId, table.questionIdx] })],
);
