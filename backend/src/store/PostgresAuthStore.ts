import { randomBytes, randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import type { AuthUser } from "@quizblast/shared";
import type { DrizzleDb } from "../db/client.js";
import { sessions, users } from "../db/schema.js";
import type { AuthSession, AuthStore } from "./AuthStore.js";

function mapUserRow(row: typeof users.$inferSelect): AuthUser {
  return {
    id: row.id,
    username: row.username,
    createdAt: row.createdAt.toISOString(),
  };
}

export class PostgresAuthStore implements AuthStore {
  constructor(private readonly db: DrizzleDb) {}

  async signIn(username: string): Promise<AuthSession> {
    const display = username.trim();
    const key = display.toLowerCase();

    let [userRow] = await this.db.select().from(users).where(eq(users.usernameKey, key)).limit(1);

    if (!userRow) {
      const id = `usr_${randomUUID()}`;
      const inserted = await this.db
        .insert(users)
        .values({
          id,
          username: display,
          usernameKey: key,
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

    const token = `sess_${randomBytes(24).toString("base64url")}`;
    await this.db.insert(sessions).values({
      token,
      userId: userRow.id,
      createdAt: new Date(),
    });

    return { token, user: mapUserRow(userRow) };
  }

  async getUserByToken(token: string): Promise<AuthUser | undefined> {
    const [row] = await this.db
      .select({ user: users })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .where(eq(sessions.token, token))
      .limit(1);
    return row ? mapUserRow(row.user) : undefined;
  }

  async logout(token: string): Promise<void> {
    await this.db.delete(sessions).where(eq(sessions.token, token));
  }
}
