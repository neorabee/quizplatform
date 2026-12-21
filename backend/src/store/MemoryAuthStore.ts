import { randomBytes, randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import type { AuthUser } from "@quizblast/shared";
import { InvalidCredentialsError, type AuthSession, type AuthStore } from "./AuthStore.js";

export class MemoryAuthStore implements AuthStore {
  private usersById = new Map<string, AuthUser>();
  private userIdsByName = new Map<string, string>();
  private passwordHashes = new Map<string, string>();
  private sessions = new Map<string, string>();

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
        createdAt: new Date().toISOString(),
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

    const token = `sess_${randomBytes(24).toString("base64url")}`;
    this.sessions.set(token, user.id);
    return { token, user: { ...user } };
  }

  async getUserByToken(token: string): Promise<AuthUser | undefined> {
    const userId = this.sessions.get(token);
    if (!userId) return undefined;
    const user = this.usersById.get(userId);
    return user ? { ...user } : undefined;
  }

  async logout(token: string): Promise<void> {
    this.sessions.delete(token);
  }
}
