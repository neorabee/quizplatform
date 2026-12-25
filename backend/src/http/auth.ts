import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import {
  LoginRequestSchema,
  LoginResponseSchema,
  LogoutResponseSchema,
  MeResponseSchema,
  type AuthUser,
} from "@quizblast/shared";
import { InvalidCredentialsError, type AuthStore } from "../store/AuthStore.js";
import type { HistoryStore } from "../store/HistoryStore.js";
import type { QuizStore } from "../store/QuizStore.js";
import { FailureLockout, TokenBucketLimiter, retryAfterSeconds } from "../rateLimit.js";

const LOGIN_IP_CAPACITY = 20;
const LOGIN_IP_REFILL_PER_SECOND = 20 / (5 * 60);
const NEW_ACCOUNT_CAPACITY = 5;
const NEW_ACCOUNT_REFILL_PER_SECOND = 5 / (60 * 60);
const LOGIN_FAILURE_LIMIT = 5;
const LOGIN_FAILURE_WINDOW_MS = 15 * 60 * 1000;

export const OwnerKeySchema = z.string().trim().min(4).max(128);

export type AuthResolution =
  | { ok: true; user?: AuthUser; token?: string }
  | { ok: false; status: 401; code: string; message: string };

export type OwnerResolution =
  | { ok: true; ownerKey: string; user?: AuthUser; token?: string }
  | { ok: false; status: 400 | 401; code: string; message: string };

export function userOwnerKey(userId: string): string {
  return `user_${userId}`;
}

function parseBearerToken(request: FastifyRequest): { present: boolean; token?: string } {
  const rawHeader = request.headers.authorization;
  const header = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
  if (!header || header.trim().length === 0) {
    return { present: false };
  }
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (!match?.[1]) {
    return { present: true };
  }
  return { present: true, token: match[1].trim() };
}

export async function resolveRequestAuth(
  request: FastifyRequest,
  authStore: AuthStore,
): Promise<AuthResolution> {
  const parsed = parseBearerToken(request);
  if (!parsed.present) {
    return { ok: true };
  }
  if (!parsed.token) {
    return {
      ok: false,
      status: 401,
      code: "invalid_session",
      message: "Sign in again to continue.",
    };
  }
  const user = await authStore.getUserByToken(parsed.token);
  if (!user) {
    return {
      ok: false,
      status: 401,
      code: "invalid_session",
      message: "Your session expired. Sign in again.",
    };
  }
  return { ok: true, user, token: parsed.token };
}

/**
 * Signed-in requests are always scoped to the account resolved from the bearer
 * token (client-supplied owner keys are ignored). Requests without a token keep
 * working as guest sessions scoped by ownerKey.
 */
export async function resolveOwnerKey(
  request: FastifyRequest,
  authStore: AuthStore,
  fallbackOwnerKey: unknown,
): Promise<OwnerResolution> {
  const auth = await resolveRequestAuth(request, authStore);
  if (!auth.ok) return auth;

  if (auth.user) {
    return {
      ok: true,
      ownerKey: userOwnerKey(auth.user.id),
      user: auth.user,
      token: auth.token,
    };
  }

  const parsedOwner = OwnerKeySchema.safeParse(fallbackOwnerKey);
  if (!parsedOwner.success) {
    return {
      ok: false,
      status: 400,
      code: "owner_key_required",
      message: "ownerKey is required",
    };
  }
  return { ok: true, ownerKey: parsedOwner.data };
}

export type OptionalLikerResolution =
  { ok: true; likerKey?: string } | { ok: false; status: 401; code: string; message: string };

/** Resolve an optional viewer identity for public listing/detail `liked` flags. */
export async function resolveOptionalLikerKey(
  request: FastifyRequest,
  authStore: AuthStore,
  fallbackOwnerKey: unknown,
): Promise<OptionalLikerResolution> {
  const auth = await resolveRequestAuth(request, authStore);
  if (!auth.ok) return auth;
  if (auth.user) {
    return { ok: true, likerKey: userOwnerKey(auth.user.id) };
  }
  const parsedOwner = OwnerKeySchema.safeParse(fallbackOwnerKey);
  return parsedOwner.success ? { ok: true, likerKey: parsedOwner.data } : { ok: true };
}

export type AdminResolution =
  | { ok: true; user: AuthUser; token: string }
  | { ok: false; status: 401 | 403; code: string; message: string };

/** Require a valid session whose account has the admin flag. */
export async function requireAdmin(
  request: FastifyRequest,
  authStore: AuthStore,
): Promise<AdminResolution> {
  const auth = await resolveRequestAuth(request, authStore);
  if (!auth.ok) return auth;
  if (!auth.user || !auth.token) {
    return {
      ok: false,
      status: 401,
      code: "auth_required",
      message: "Sign in as an administrator to continue.",
    };
  }
  if (!auth.user.isAdmin) {
    return {
      ok: false,
      status: 403,
      code: "admin_required",
      message: "Administrator access required.",
    };
  }
  return { ok: true, user: auth.user, token: auth.token };
}

export async function registerAuthRoutes(
  app: FastifyInstance,
  authStore: AuthStore,
  quizStore: QuizStore,
  historyStore: HistoryStore,
): Promise<void> {
  const loginIpLimiter = new TokenBucketLimiter({
    capacity: LOGIN_IP_CAPACITY,
    refillPerSecond: LOGIN_IP_REFILL_PER_SECOND,
  });
  const newAccountLimiter = new TokenBucketLimiter({
    capacity: NEW_ACCOUNT_CAPACITY,
    refillPerSecond: NEW_ACCOUNT_REFILL_PER_SECOND,
  });
  const failureLockout = new FailureLockout({
    maxFailures: LOGIN_FAILURE_LIMIT,
    windowMs: LOGIN_FAILURE_WINDOW_MS,
  });

  const rejectRateLimited = (reply: FastifyReply, retryAfterMs: number, message: string) => {
    const seconds = retryAfterSeconds(retryAfterMs);
    return reply
      .header("Retry-After", String(seconds))
      .code(429)
      .send({ code: "rate_limited", message });
  };

  app.post("/auth/login", async (request, reply) => {
    const parsed = LoginRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        code: "invalid_payload",
        message: parsed.error.issues[0]?.message ?? "Invalid login payload",
      });
    }

    const clientIp = request.ip || request.socket.remoteAddress || "unknown";
    const ipDecision = loginIpLimiter.consume(`login:${clientIp}`);
    if (!ipDecision.allowed) {
      return rejectRateLimited(
        reply,
        ipDecision.retryAfterMs,
        "Too many sign-in attempts. Take a breather and try again shortly.",
      );
    }

    const usernameKey = parsed.data.username.trim().toLowerCase();
    const failureDecision = failureLockout.check(usernameKey);
    if (!failureDecision.allowed) {
      return rejectRateLimited(
        reply,
        failureDecision.retryAfterMs,
        "Too many failed sign-in attempts for that account. Try again later.",
      );
    }

    try {
      const existingUser = await authStore.getUserByUsername(parsed.data.username);
      if (!existingUser) {
        const signupDecision = newAccountLimiter.consume(`signup:${clientIp}`);
        if (!signupDecision.allowed) {
          return rejectRateLimited(
            reply,
            signupDecision.retryAfterMs,
            "Too many new accounts from this network. Sign in to an existing account or try again later.",
          );
        }
      }

      const session = await authStore.signIn(parsed.data.username, parsed.data.password);
      failureLockout.clear(usernameKey);
      const guestOwnerKey = parsed.data.guestOwnerKey;
      // Only migrate anonymous guest data; never let a client ask to absorb
      // another account's `user_*` namespace by guessing its owner key.
      if (guestOwnerKey && !guestOwnerKey.startsWith("user_")) {
        const accountOwnerKey = userOwnerKey(session.user.id);
        if (guestOwnerKey !== accountOwnerKey) {
          await quizStore.claimOwner(guestOwnerKey, accountOwnerKey);
          await historyStore.claimOwner(guestOwnerKey, accountOwnerKey);
        }
      }
      return reply.send(LoginResponseSchema.parse({ token: session.token, user: session.user }));
    } catch (err) {
      if (err instanceof InvalidCredentialsError) {
        failureLockout.recordFailure(usernameKey);
        return reply.code(401).send({ code: err.code, message: err.message });
      }
      request.log.error({ err }, "Failed to sign in");
      return reply.code(500).send({
        code: "auth_failed",
        message: "Couldn't sign in right now. Try again?",
      });
    }
  });

  app.get("/auth/me", async (request, reply) => {
    const auth = await resolveRequestAuth(request, authStore);
    if (!auth.ok) {
      return reply.code(auth.status).send({ code: auth.code, message: auth.message });
    }
    if (!auth.user) {
      return reply.code(401).send({
        code: "auth_required",
        message: "Sign in to continue.",
      });
    }
    return reply.send(MeResponseSchema.parse({ user: auth.user }));
  });

  app.post("/auth/logout", async (request, reply) => {
    const parsed = parseBearerToken(request);
    if (parsed.token) {
      await authStore.logout(parsed.token);
    }
    return reply.send(LogoutResponseSchema.parse({ ok: true }));
  });
}
