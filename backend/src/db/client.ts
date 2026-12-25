import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema.js";

export function createPostgresPool(databaseUrl: string): Pool {
  return new Pool({
    connectionString: databaseUrl,
    max: 10,
  });
}

export function createDrizzleDb(pool: Pool) {
  return drizzle(pool, { schema });
}

export type DrizzleDb = ReturnType<typeof createDrizzleDb>;

export const INIT_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  username_key TEXT NOT NULL UNIQUE,
  password_hash TEXT,
  is_admin BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 days')
);

CREATE INDEX IF NOT EXISTS sessions_expires_at_idx ON sessions (expires_at);

CREATE TABLE IF NOT EXISTS quizzes (
  id TEXT PRIMARY KEY,
  owner_key TEXT NOT NULL,
  title TEXT NOT NULL,
  quiz_type TEXT NOT NULL DEFAULT 'trivia',
  genre TEXT NOT NULL DEFAULT 'general',
  is_public BOOLEAN NOT NULL DEFAULT FALSE,
  view_count INTEGER NOT NULL DEFAULT 0,
  like_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS quiz_likes (
  quiz_id TEXT NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  liker_key TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (quiz_id, liker_key)
);

CREATE INDEX IF NOT EXISTS quiz_likes_liker_key_idx ON quiz_likes (liker_key);

CREATE TABLE IF NOT EXISTS questions (
  id TEXT PRIMARY KEY,
  quiz_id TEXT NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  type TEXT NOT NULL DEFAULT 'mcq',
  text TEXT NOT NULL,
  image_url TEXT,
  time_limit_s INTEGER NOT NULL DEFAULT 20,
  options JSONB NOT NULL,
  correct JSONB NOT NULL
);

CREATE TABLE IF NOT EXISTS games (
  id TEXT PRIMARY KEY,
  quiz_id TEXT NOT NULL,
  owner_key TEXT NOT NULL,
  quiz_title TEXT NOT NULL,
  question_prompts JSONB NOT NULL DEFAULT '[]'::jsonb,
  code TEXT NOT NULL,
  total_questions INTEGER NOT NULL DEFAULT 0,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS game_players (
  id TEXT PRIMARY KEY,
  game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  avatar_seed TEXT NOT NULL DEFAULT 'fun-emoji:player',
  final_score INTEGER NOT NULL DEFAULT 0,
  final_rank INTEGER NOT NULL DEFAULT 1,
  history_token_hash TEXT
);

CREATE TABLE IF NOT EXISTS game_answers (
  game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  player_id TEXT NOT NULL REFERENCES game_players(id) ON DELETE CASCADE,
  question_idx INTEGER NOT NULL,
  choice JSONB NOT NULL,
  correct BOOLEAN NOT NULL,
  response_ms INTEGER NOT NULL,
  points INTEGER NOT NULL,
  PRIMARY KEY (game_id, player_id, question_idx)
);

ALTER TABLE games ADD COLUMN IF NOT EXISTS total_questions INTEGER NOT NULL DEFAULT 0;
ALTER TABLE games DROP CONSTRAINT IF EXISTS games_quiz_id_fkey;
ALTER TABLE games DROP CONSTRAINT IF EXISTS games_quiz_id_quizzes_id_fk;
ALTER TABLE games ADD COLUMN IF NOT EXISTS owner_key TEXT NOT NULL DEFAULT '';
ALTER TABLE games ADD COLUMN IF NOT EXISTS quiz_title TEXT NOT NULL DEFAULT '';
ALTER TABLE games ADD COLUMN IF NOT EXISTS question_prompts JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE game_players ADD COLUMN IF NOT EXISTS history_token_hash TEXT;
CREATE INDEX IF NOT EXISTS games_owner_key_idx ON games (owner_key);
UPDATE games g
SET owner_key = q.owner_key, quiz_title = q.title
FROM quizzes q
WHERE g.quiz_id = q.id AND (g.owner_key = '' OR g.quiz_title = '');
UPDATE games g
SET question_prompts = COALESCE(
  (SELECT jsonb_agg(q.text ORDER BY q.position) FROM questions q WHERE q.quiz_id = g.quiz_id),
  '[]'::jsonb
)
WHERE g.question_prompts = '[]'::jsonb;
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 days');
ALTER TABLE quizzes ADD COLUMN IF NOT EXISTS quiz_type TEXT NOT NULL DEFAULT 'trivia';
ALTER TABLE quizzes ADD COLUMN IF NOT EXISTS genre TEXT NOT NULL DEFAULT 'general';
ALTER TABLE quizzes ADD COLUMN IF NOT EXISTS is_public BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE quizzes ADD COLUMN IF NOT EXISTS view_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE quizzes ADD COLUMN IF NOT EXISTS like_count INTEGER NOT NULL DEFAULT 0;
`;

export async function ensurePostgresSchema(pool: Pool): Promise<void> {
  await pool.query(INIT_SQL);
}
