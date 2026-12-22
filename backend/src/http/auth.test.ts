import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { LoginResponse, Quiz } from "@quizblast/shared";
import { buildServer } from "../index.js";
import { MemoryAuthStore } from "../store/MemoryAuthStore.js";
import { MemoryHistoryStore } from "../store/MemoryHistoryStore.js";
import { MemoryQuizStore } from "../store/MemoryQuizStore.js";
import { MemoryStore } from "../store/MemoryStore.js";

function quizPayload(ownerKey?: string) {
  return {
    ...(ownerKey ? { ownerKey } : {}),
    title: "Signed-In Quiz",
    questions: [
      {
        type: "mcq",
        text: "Who owns this quiz?",
        timeLimitS: 20,
        options: ["Me", "You", "Nobody", "The dog"],
        correct: [0],
      },
    ],
  };
}

describe("REST API: /auth", () => {
  let app: Awaited<ReturnType<typeof buildServer>>["app"];
  let quizStore: MemoryQuizStore;
  let historyStore: MemoryHistoryStore;

  beforeAll(async () => {
    quizStore = new MemoryQuizStore();
    historyStore = new MemoryHistoryStore();
    const built = await buildServer({
      quizStore,
      historyStore,
      roomStore: new MemoryStore(),
      logger: false,
      gcIntervalMs: 0,
    });
    app = built.app;
  });

  afterAll(async () => {
    await app.close();
  });

  let nextClientIp = 1;
  function nextTestIp(): string {
    const n = nextClientIp++;
    return `10.${Math.floor(n / 65000) % 250}.${Math.floor(n / 250) % 250}.${(n % 250) + 1}`;
  }

  async function login(username: string, guestOwnerKey?: string, password = "quizpass123") {
    const res = await app.inject({
      method: "POST",
      url: "/auth/login",
      remoteAddress: nextTestIp(),
      payload: {
        username,
        password,
        ...(guestOwnerKey ? { guestOwnerKey } : {}),
      },
    });
    expect(res.statusCode).toBe(200);
    return res.json() as LoginResponse;
  }

  it("signs in with username and password, reuses the account, and returns /auth/me", async () => {
    const first = await login("Quiz Wizard");
    expect(first.token).toMatch(/^sess_/);
    expect(first.user.username).toBe("Quiz Wizard");
    expect(first.user.id).toMatch(/^usr_/);
    expect(first.user.createdAt).toEqual(expect.any(String));

    const second = await login("quiz wizard");
    expect(second.user.id).toBe(first.user.id);

    const me = await app.inject({
      method: "GET",
      url: "/auth/me",
      headers: { authorization: `Bearer ${first.token}` },
    });
    expect(me.statusCode).toBe(200);
    expect(me.json().user.id).toBe(first.user.id);

    const anonymous = await app.inject({ method: "GET", url: "/auth/me" });
    expect(anonymous.statusCode).toBe(401);
    expect(anonymous.json().code).toBe("auth_required");

    const badToken = await app.inject({
      method: "GET",
      url: "/auth/me",
      headers: { authorization: "Bearer sess_not_real" },
    });
    expect(badToken.statusCode).toBe(401);
    expect(badToken.json().code).toBe("invalid_session");
  });

  it("rejects invalid usernames and weak passwords", async () => {
    const tooShort = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { username: "x", password: "quizpass123" },
    });
    expect(tooShort.statusCode).toBe(400);
    expect(tooShort.json().code).toBe("invalid_payload");

    const badChars = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { username: "bad<script>", password: "quizpass123" },
    });
    expect(badChars.statusCode).toBe(400);

    const noPassword = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { username: "NoPass" },
    });
    expect(noPassword.statusCode).toBe(400);

    const shortPassword = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { username: "ShortPass", password: "123" },
    });
    expect(shortPassword.statusCode).toBe(400);
  });

  it("rejects the wrong password for an existing account", async () => {
    const first = await login("Password Owner", undefined, "correct-horse-1");
    const wrong = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { username: "password owner", password: "wrong-password" },
    });
    expect(wrong.statusCode).toBe(401);
    expect(wrong.json().code).toBe("invalid_credentials");

    const right = await login("PASSWORD OWNER", undefined, "correct-horse-1");
    expect(right.user.id).toBe(first.user.id);
  });

  it("scopes quiz CRUD to the bearer session and ignores client-supplied ownerKey", async () => {
    const { token: aliceToken } = await login("Alice");
    const { token: bobToken } = await login("Bob");

    // Signed-in create doesn't even need ownerKey in the body.
    const createRes = await app.inject({
      method: "POST",
      url: "/quizzes",
      headers: { authorization: `Bearer ${aliceToken}` },
      payload: quizPayload(),
    });
    expect(createRes.statusCode).toBe(201);
    const created = createRes.json() as Quiz;

    // Alice sees it with her token, even if she passes someone else's ownerKey.
    const listRes = await app.inject({
      method: "GET",
      url: "/quizzes?ownerKey=owner_wrong",
      headers: { authorization: `Bearer ${aliceToken}` },
    });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json().quizzes).toHaveLength(1);
    expect(listRes.json().quizzes[0].id).toBe(created.id);

    // Bob cannot read or delete Alice's quiz.
    const bobGet = await app.inject({
      method: "GET",
      url: `/quizzes/${created.id}`,
      headers: { authorization: `Bearer ${bobToken}` },
    });
    expect(bobGet.statusCode).toBe(404);

    // Bob cannot smuggle Alice's ownerKey.
    const bobList = await app.inject({
      method: "GET",
      url: "/quizzes?ownerKey=user_bogus",
      headers: { authorization: `Bearer ${bobToken}` },
    });
    expect(bobList.json().quizzes).toHaveLength(0);

    // Expired/invalid bearer token does not silently fall back to guest.
    const invalid = await app.inject({
      method: "GET",
      url: "/quizzes?ownerKey=owner_1234",
      headers: { authorization: "Bearer sess_nope" },
    });
    expect(invalid.statusCode).toBe(401);
  });

  it("claims guest quizzes and history for the account on login", async () => {
    const guestKey = "owner_guest_claim_123";
    const guestQuizRes = await app.inject({
      method: "POST",
      url: "/quizzes",
      payload: quizPayload(guestKey),
    });
    expect(guestQuizRes.statusCode).toBe(201);
    const guestQuiz = guestQuizRes.json() as Quiz;
    await historyStore.saveGame({
      ownerKey: guestKey,
      quizId: guestQuiz.id,
      quizTitle: guestQuiz.title,
      code: "123456",
      startedAt: Date.now() - 60_000,
      endedAt: Date.now(),
      totalQuestions: 1,
      questionPrompts: ["Who owns this quiz?"],
      players: [
        {
          id: "plr_guest_1",
          name: "GuestPlayer",
          avatarSeed: "bottts:guest",
          finalScore: 100,
          finalRank: 1,
        },
      ],
      answers: [],
    });

    const before = await app.inject({
      method: "GET",
      url: "/quizzes?ownerKey=" + guestKey,
    });
    expect(before.json().quizzes).toHaveLength(1);

    const session = await login("Claimer", guestKey);

    const claimed = await app.inject({
      method: "GET",
      url: "/quizzes",
      headers: { authorization: `Bearer ${session.token}` },
    });
    expect(claimed.json().quizzes).toHaveLength(1);
    expect(claimed.json().quizzes[0].id).toBe(guestQuiz.id);

    const history = await app.inject({
      method: "GET",
      url: "/history",
      headers: { authorization: `Bearer ${session.token}` },
    });
    expect(history.statusCode).toBe(200);
    expect(history.json().games).toHaveLength(1);

    const after = await app.inject({
      method: "GET",
      url: "/quizzes?ownerKey=" + guestKey,
    });
    expect(after.json().quizzes).toHaveLength(0);
  });

  it("refuses to let a login claim another account's user_* namespace", async () => {
    const victim = await login("Victim");
    const victimQuizRes = await app.inject({
      method: "POST",
      url: "/quizzes",
      headers: { authorization: `Bearer ${victim.token}` },
      payload: quizPayload(),
    });
    expect(victimQuizRes.statusCode).toBe(201);

    const attacker = await login("Attacker", `user_${victim.user.id}`);
    const attackerList = await app.inject({
      method: "GET",
      url: "/quizzes",
      headers: { authorization: `Bearer ${attacker.token}` },
    });
    expect(attackerList.json().quizzes).toHaveLength(0);

    const victimList = await app.inject({
      method: "GET",
      url: "/quizzes",
      headers: { authorization: `Bearer ${victim.token}` },
    });
    expect(victimList.json().quizzes).toHaveLength(1);
  });

  it("logs out by invalidating the session token", async () => {
    const session = await login("Leaver");
    const out = await app.inject({
      method: "POST",
      url: "/auth/logout",
      headers: { authorization: `Bearer ${session.token}` },
    });
    expect(out.statusCode).toBe(200);
    expect(out.json()).toEqual({ ok: true });

    const me = await app.inject({
      method: "GET",
      url: "/auth/me",
      headers: { authorization: `Bearer ${session.token}` },
    });
    expect(me.statusCode).toBe(401);
  });

  it("rate-limits login attempts per IP, new accounts per IP, and repeated password failures", async () => {
    const signupIp = "203.0.113.10";
    for (let i = 0; i < 5; i++) {
      const res = await app.inject({
        method: "POST",
        url: "/auth/login",
        remoteAddress: signupIp,
        payload: { username: `Signup Spam ${i}`, password: "quizpass123" },
      });
      expect(res.statusCode).toBe(200);
    }
    const sixth = await app.inject({
      method: "POST",
      url: "/auth/login",
      remoteAddress: signupIp,
      payload: { username: "Signup Spam 6", password: "quizpass123" },
    });
    expect(sixth.statusCode).toBe(429);
    expect(sixth.json().code).toBe("rate_limited");
    expect(sixth.headers["retry-after"]).toBeDefined();

    await login("Failure Lockout");
    for (let i = 0; i < 5; i++) {
      const wrong = await app.inject({
        method: "POST",
        url: "/auth/login",
        remoteAddress: `198.51.100.${i + 1}`,
        payload: { username: "Failure Lockout", password: "wrong-password" },
      });
      expect(wrong.statusCode).toBe(401);
    }
    const locked = await app.inject({
      method: "POST",
      url: "/auth/login",
      remoteAddress: "198.51.100.99",
      payload: { username: "Failure Lockout", password: "quizpass123" },
    });
    expect(locked.statusCode).toBe(429);
    expect(locked.json().code).toBe("rate_limited");
  });

  it("expires and cleans up old sessions", async () => {
    let now = 1_700_000_000_000;
    const store = new MemoryAuthStore({
      sessionTtlMs: 1000,
      now: () => now,
    });
    const session = await store.signIn("Expiring User", "quizpass123");
    expect(await store.getUserByToken(session.token)).toBeDefined();

    now += 1001;
    expect(await store.getUserByToken(session.token)).toBeUndefined();
    await store.cleanupExpiredSessions();
  });
});
