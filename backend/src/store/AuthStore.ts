import type { AuthUser } from "@quizblast/shared";

export interface AuthSession {
  token: string;
  user: AuthUser;
}

export interface AuthStore {
  signIn(username: string): Promise<AuthSession>;
  getUserByToken(token: string): Promise<AuthUser | undefined>;
  logout(token: string): Promise<void>;
}
