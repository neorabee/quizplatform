import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { LoginResponse, Quiz } from "@quizblast/shared";
import { buildServer } from "../index.js";
import { MemoryHistoryStore } from "../store/MemoryHistoryStore.js";
import { MemoryQuizStore } from "../store/MemoryQuizStore.js";
import { MemoryStore } from "../store/MemoryStore.js";

function quizPayload(title: string, isPublic: boolean) {
  return {
    title,
    isPublic,
    questions: [
      {
        type: "mcq",
        text: "Pick the right answer",
        timeLimitS: 20,
        options: ["A", "B", "C", "D"],
        correct: [0],
      },
    ],
  };
}

describe("REST API: /admin", () => {
  let app: Awaited<ReturnType<typeof buildServer>>["app"];
  let quizStore: MemoryQuizStore;
  let historyStore: MemoryHistoryStore;
  let nextClientIp = 1;

  function nextTestIp(): string {
    const n = nextClientIp++;
    return `10.${Math.floor(n / 65000) % 250}.${Math.floor(n / 250) % 250}.${(n % 250) + 1}`;
  }

  async function login(username: string, password = "quizpass123") {
    const res = await app.inject({
      method: "POST",
      url: "/auth/login",
      remoteAddress: nextTestIp(),
      payload: { username, password },
    });
    expect(res.statusCode).toBe(200);
    return res.json() as LoginResponse;
  }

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

  it("seeds the admin account and protects admin routes from anonymous and regular users", async () => {
    const regular = await login("Regular User");
    expect(regular.user.isAdmin).toBe(false);

    const admin = await login("Rabee", "ir0cks123");
    expect(admin.user.isAdmin).toBe(true);
    expect(admin.user.username).toBe("Rabee");

    const wrongAdminPassword = await app.inject({
      method: "POST",
      url: "/auth/login",
      remoteAddress: nextTestIp(),
      payload: { username: "Rabee", password: "not-the-admin-password" },
    });
    expect(wrongAdminPassword.statusCode).toBe(401);
    expect(wrongAdminPassword.json().code).toBe("invalid_credentials");

    const anonymous = await app.inject({ method: "GET", url: "/admin/users" });
    expect(anonymous.statusCode).toBe(401);
    expect(anonymous.json().code).toBe("auth_required");

    for (const [method, url] of [
      ["GET", "/admin/users"],
      ["GET", "/admin/quizzes"],
      ["GET", "/admin/quizzes/quiz_any"],
      ["PUT", "/admin/quizzes/quiz_any"],
      ["DELETE", "/admin/quizzes/quiz_any"],
    ] as const) {
      const res = await app.inject({
        method,
        url,
        headers: { authorization: `Bearer ${regular.token}` },
      });
      expect(res.statusCode).toBe(403);
      expect(res.json().code).toBe("admin_required");
    }
  });

  it("lists users without leaking password hashes and only lists public quizzes", async () => {
    const regular = await login("Quiz Owner");
    // Username casing is case-insensitive for the seeded account.
    const actualAdmin = await login("RABEE", "ir0cks123");
    expect(actualAdmin.user.isAdmin).toBe(true);
    expect(actualAdmin.user.username).toBe("Rabee");

    const publicQuizRes = await app.inject({
      method: "POST",
      url: "/quizzes",
      headers: { authorization: `Bearer ${regular.token}` },
      payload: quizPayload("Admin Target Public Quiz", true),
    });
    expect(publicQuizRes.statusCode).toBe(201);
    const publicQuiz = publicQuizRes.json() as Quiz;

    const privateQuizRes = await app.inject({
      method: "POST",
      url: "/quizzes",
      headers: { authorization: `Bearer ${regular.token}` },
      payload: quizPayload("Admin Target Private Quiz", false),
    });
    expect(privateQuizRes.statusCode).toBe(201);

    const usersRes = await app.inject({
      method: "GET",
      url: "/admin/users",
      headers: { authorization: `Bearer ${actualAdmin.token}` },
    });
    expect(usersRes.statusCode).toBe(200);
    const users = usersRes.json().users as Array<Record<string, unknown>>;
    expect(users.find((user) => user.username === "Rabee")).toMatchObject({ isAdmin: true });
    expect(users.find((user) => user.username === "Quiz Owner")).toMatchObject({
      isAdmin: false,
    });
    for (const user of users) {
      expect(user).not.toHaveProperty("passwordHash");
      expect(user).not.toHaveProperty("password_hash");
    }

    const quizzesRes = await app.inject({
      method: "GET",
      url: "/admin/quizzes",
      headers: { authorization: `Bearer ${actualAdmin.token}` },
    });
    expect(quizzesRes.statusCode).toBe(200);
    const listed = quizzesRes.json().quizzes as Array<{ id: string; title: string }>;
    expect(listed.map((quiz) => quiz.id)).toContain(publicQuiz.id);
    expect(listed.map((quiz) => quiz.title)).not.toContain("Admin Target Private Quiz");

    const editPublic = await app.inject({
      method: "GET",
      url: `/admin/quizzes/${publicQuiz.id}`,
      headers: { authorization: `Bearer ${actualAdmin.token}` },
    });
    expect(editPublic.statusCode).toBe(200);
    expect(editPublic.json()).toMatchObject({
      id: publicQuiz.id,
      title: "Admin Target Public Quiz",
    });
    expect(editPublic.json().questions[0].correct).toEqual([0]);

    const updatePublic = await app.inject({
      method: "PUT",
      url: `/admin/quizzes/${publicQuiz.id}`,
      headers: { authorization: `Bearer ${actualAdmin.token}` },
      payload: {
        title: "Admin Edited Public Quiz",
        quizType: "exam",
        genre: "science",
        questions: [
          {
            type: "mcq",
            text: "Edited question",
            timeLimitS: 30,
            options: ["One", "Two", "Three", "Four"],
            correct: [2],
          },
        ],
      },
    });
    expect(updatePublic.statusCode).toBe(200);
    expect(updatePublic.json()).toMatchObject({
      id: publicQuiz.id,
      title: "Admin Edited Public Quiz",
      quizType: "exam",
      genre: "science",
      isPublic: true,
    });
    expect(updatePublic.json().questions[0]).toMatchObject({
      text: "Edited question",
      correct: [2],
    });

    const editPrivate = await app.inject({
      method: "GET",
      url: `/admin/quizzes/${privateQuizRes.json().id}`,
      headers: { authorization: `Bearer ${actualAdmin.token}` },
    });
    expect(editPrivate.statusCode).toBe(404);

    const updatePrivate = await app.inject({
      method: "PUT",
      url: `/admin/quizzes/${privateQuizRes.json().id}`,
      headers: { authorization: `Bearer ${actualAdmin.token}` },
      payload: { title: "Nope" },
    });
    expect(updatePrivate.statusCode).toBe(404);

    const deletePrivate = await app.inject({
      method: "DELETE",
      url: `/admin/quizzes/${privateQuizRes.json().id}`,
      headers: { authorization: `Bearer ${actualAdmin.token}` },
    });
    expect(deletePrivate.statusCode).toBe(404);

    const deletePublic = await app.inject({
      method: "DELETE",
      url: `/admin/quizzes/${publicQuiz.id}`,
      headers: { authorization: `Bearer ${actualAdmin.token}` },
    });
    expect(deletePublic.statusCode).toBe(200);
    expect(deletePublic.json()).toEqual({ deleted: true });

    const secondDelete = await app.inject({
      method: "DELETE",
      url: `/admin/quizzes/${publicQuiz.id}`,
      headers: { authorization: `Bearer ${actualAdmin.token}` },
    });
    expect(secondDelete.statusCode).toBe(404);

    const quizAfterDelete = await app.inject({
      method: "GET",
      url: `/quizzes/public/${publicQuiz.id}`,
    });
    expect(quizAfterDelete.statusCode).toBe(404);
  });
});
