import type { AuthUser } from "@quizblast/shared";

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
  getUserByToken(token: string): Promise<AuthUser | undefined>;
  logout(token: string): Promise<void>;
}
