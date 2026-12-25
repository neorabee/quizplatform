import { randomBytes, randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import type { AuthUser } from "@quizblast/shared";
import {
  InvalidCredentialsError,
  SESSION_TTL_MS,
  type AuthSession,
  type AuthStore,
} from "./AuthStore.js";

export interface MemoryAuthStoreOptions {
  sessionTtlMs?: number;
  maxSessionsPerUser?: number;
  now?: () => number;
}

interface StoredSession {
  userId: string;
  expiresAt: number;
}

export class MemoryAuthStore implements AuthStore {
  private usersById = new Map<string, AuthUser>();
  private userIdsByName = new Map<string, string>();
  private passwordHashes = new Map<string, string>();
  private sessions = new Map<string, StoredSession>();
  private readonly sessionTtlMs: number;
  private readonly maxSessionsPerUser: number;
  private readonly now: () => number;

  constructor(options: MemoryAuthStoreOptions = {}) {
    this.sessionTtlMs = options.sessionTtlMs ?? SESSION_TTL_MS;
    this.maxSessionsPerUser = options.maxSessionsPerUser ?? 10;
    this.now = options.now ?? Date.now;
  }

  private pruneExpiredSessions(now = this.now()): void {
    for (const [token, session] of this.sessions) {
      if (session.expiresAt <= now) {
        this.sessions.delete(token);
      }
    }
  }

  private enforceSessionCap(userId: string): void {
    const tokens: string[] = [];
    for (const [token, session] of this.sessions) {
      if (session.userId === userId) tokens.push(token);
    }
    while (tokens.length > this.maxSessionsPerUser) {
      const oldest = tokens.shift();
      if (!oldest) break;
      this.sessions.delete(oldest);
    }
  }

  async signIn(username: string, password: string): Promise<AuthSession> {
    const display = username.trim();
    const key = display.toLowerCase();
    let userId = this.userIdsByName.get(key);
    let user = userId ? this.usersById.get(userId) : undefined;

    if (!user) {
      userId = `usr_${randomUUID()}`;
      user = {
        id: userId,
        username: display,
        createdAt: new Date(this.now()).toISOString(),
        isAdmin: false,
      };
      this.usersById.set(userId, user);
      this.userIdsByName.set(key, userId);
      this.passwordHashes.set(userId, await bcrypt.hash(password, 10));
    } else {
      const existingHash = this.passwordHashes.get(user.id);
      if (!existingHash) {
        this.passwordHashes.set(user.id, await bcrypt.hash(password, 10));
      } else if (!(await bcrypt.compare(password, existingHash))) {
        throw new InvalidCredentialsError();
      }
    }

    const now = this.now();
    this.pruneExpiredSessions(now);
    const token = `sess_${randomBytes(24).toString("base64url")}`;
    this.sessions.set(token, { userId: user.id, expiresAt: now + this.sessionTtlMs });
    this.enforceSessionCap(user.id);
    return { token, user: { ...user } };
  }

  async getUserByUsername(username: string): Promise<AuthUser | undefined> {
    const userId = this.userIdsByName.get(username.trim().toLowerCase());
    const user = userId ? this.usersById.get(userId) : undefined;
    return user ? { ...user } : undefined;
  }

  async getUserByToken(token: string): Promise<AuthUser | undefined> {
    const session = this.sessions.get(token);
    if (!session) return undefined;
    if (session.expiresAt <= this.now()) {
      this.sessions.delete(token);
      return undefined;
    }
    const user = this.usersById.get(session.userId);
    return user ? { ...user } : undefined;
  }

  async logout(token: string): Promise<void> {
    this.sessions.delete(token);
  }

  async ensureAdmin(username: string, password: string): Promise<AuthUser> {
    const display = username.trim();
    const key = display.toLowerCase();
    const existingId = this.userIdsByName.get(key);
    const existing = existingId ? this.usersById.get(existingId) : undefined;
    const userId = existing?.id ?? `usr_${randomUUID()}`;
    const existingHash = existing ? this.passwordHashes.get(existing.id) : undefined;
    const matches = existingHash ? await bcrypt.compare(password, existingHash) : false;

    const user: AuthUser = {
      id: userId,
      username: display,
      createdAt: existing?.createdAt ?? new Date(this.now()).toISOString(),
      isAdmin: true,
    };
    this.usersById.set(userId, user);
    this.userIdsByName.set(key, userId);
    if (!existingHash || !matches) {
      this.passwordHashes.set(userId, await bcrypt.hash(password, 10));
    } else {
      this.passwordHashes.set(userId, existingHash);
    }
    return { ...user };
  }

  async listUsers(): Promise<AuthUser[]> {
    return Array.from(this.usersById.values())
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((user) => ({ ...user }));
  }

  async cleanupExpiredSessions(): Promise<void> {
    this.pruneExpiredSessions();
  }
}
