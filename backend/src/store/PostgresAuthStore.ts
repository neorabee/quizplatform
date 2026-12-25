import { randomBytes, randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { and, asc, eq, gt, isNull, lt } from "drizzle-orm";
import type { AuthUser } from "@quizblast/shared";
import type { DrizzleDb } from "../db/client.js";
import { sessions, users } from "../db/schema.js";
import {
  InvalidCredentialsError,
  SESSION_TTL_MS,
  type AuthSession,
  type AuthStore,
} from "./AuthStore.js";

function mapUserRow(row: typeof users.$inferSelect): AuthUser {
  return {
    id: row.id,
    username: row.username,
    createdAt: row.createdAt.toISOString(),
    isAdmin: row.isAdmin,
  };
}

export class PostgresAuthStore implements AuthStore {
  constructor(private readonly db: DrizzleDb) {}

  async signIn(username: string, password: string): Promise<AuthSession> {
    const display = username.trim();
    const key = display.toLowerCase();

    let [userRow] = await this.db.select().from(users).where(eq(users.usernameKey, key)).limit(1);

    if (!userRow) {
      const id = `usr_${randomUUID()}`;
      const passwordHash = await bcrypt.hash(password, 10);
      const inserted = await this.db
        .insert(users)
        .values({
          id,
          username: display,
          usernameKey: key,
          passwordHash,
          createdAt: new Date(),
        })
        .onConflictDoNothing({ target: users.usernameKey })
        .returning();
      userRow =
        inserted[0] ??
        (await this.db.select().from(users).where(eq(users.usernameKey, key)).limit(1))[0];
    }

    if (!userRow) {
      throw new Error("Could not create or load user");
    }

    if (!userRow.passwordHash) {
      // Accounts created before passwords existed set their password on next sign-in.
      const passwordHash = await bcrypt.hash(password, 10);
      const updated = await this.db
        .update(users)
        .set({ passwordHash })
        .where(and(eq(users.id, userRow.id), isNull(users.passwordHash)))
        .returning();
      if (updated[0]) {
        userRow = updated[0];
      } else {
        const [fresh] = await this.db.select().from(users).where(eq(users.id, userRow.id)).limit(1);
        if (!fresh?.passwordHash || !(await bcrypt.compare(password, fresh.passwordHash))) {
          throw new InvalidCredentialsError();
        }
        userRow = fresh;
      }
    } else if (!(await bcrypt.compare(password, userRow.passwordHash))) {
      throw new InvalidCredentialsError();
    }

    const now = new Date();
    const token = `sess_${randomBytes(24).toString("base64url")}`;
    await this.db.insert(sessions).values({
      token,
      userId: userRow.id,
      createdAt: now,
      expiresAt: new Date(now.getTime() + SESSION_TTL_MS),
    });

    return { token, user: mapUserRow(userRow) };
  }

  async getUserByUsername(username: string): Promise<AuthUser | undefined> {
    const [row] = await this.db
      .select()
      .from(users)
      .where(eq(users.usernameKey, username.trim().toLowerCase()))
      .limit(1);
    return row ? mapUserRow(row) : undefined;
  }

  async getUserByToken(token: string): Promise<AuthUser | undefined> {
    const [row] = await this.db
      .select({ user: users })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .where(and(eq(sessions.token, token), gt(sessions.expiresAt, new Date())))
      .limit(1);
    return row ? mapUserRow(row.user) : undefined;
  }

  async logout(token: string): Promise<void> {
    await this.db.delete(sessions).where(eq(sessions.token, token));
  }

  async ensureAdmin(username: string, password: string): Promise<AuthUser> {
    const display = username.trim();
    const key = display.toLowerCase();

    let [userRow] = await this.db.select().from(users).where(eq(users.usernameKey, key)).limit(1);
    if (!userRow) {
      const inserted = await this.db
        .insert(users)
        .values({
          id: `usr_${randomUUID()}`,
          username: display,
          usernameKey: key,
          passwordHash: await bcrypt.hash(password, 10),
          isAdmin: true,
          createdAt: new Date(),
        })
        .onConflictDoNothing({ target: users.usernameKey })
        .returning();
      userRow =
        inserted[0] ??
        (await this.db.select().from(users).where(eq(users.usernameKey, key)).limit(1))[0];
    }

    if (!userRow) {
      throw new Error("Could not create or load admin account");
    }

    const passwordMatches = userRow.passwordHash
      ? await bcrypt.compare(password, userRow.passwordHash)
      : false;
    if (!userRow.isAdmin || userRow.username !== display || !passwordMatches) {
      const passwordHash = await bcrypt.hash(password, 10);
      const [updated] = await this.db
        .update(users)
        .set({ username: display, isAdmin: true, passwordHash })
        .where(eq(users.id, userRow.id))
        .returning();
      if (updated) userRow = updated;
    }

    return mapUserRow(userRow);
  }

  async listUsers(): Promise<AuthUser[]> {
    const rows = await this.db.select().from(users).orderBy(asc(users.createdAt));
    return rows.map(mapUserRow);
  }

  async cleanupExpiredSessions(): Promise<void> {
    await this.db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
  }
}
