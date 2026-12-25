import type { AuthUser } from "@quizblast/shared";

export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export interface AuthSession {
  token: string;
  user: AuthUser;
}

export class InvalidCredentialsError extends Error {
  readonly code = "invalid_credentials";

  constructor() {
    super("That username and password don't match.");
    this.name = "InvalidCredentialsError";
  }
}

export interface AuthStore {
  signIn(username: string, password: string): Promise<AuthSession>;
  getUserByUsername(username: string): Promise<AuthUser | undefined>;
  getUserByToken(token: string): Promise<AuthUser | undefined>;
  logout(token: string): Promise<void>;
  /** Ensure the configured administrator account exists with the given password. */
  ensureAdmin(username: string, password: string): Promise<AuthUser>;
  /** List safe account profiles (never password hashes). */
  listUsers(): Promise<AuthUser[]>;
  /** Remove expired sessions from durable storage. */
  cleanupExpiredSessions?(): Promise<void>;
}
