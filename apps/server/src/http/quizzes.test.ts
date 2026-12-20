import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Quiz } from "@quizblast/shared";
import { buildServer } from "../index.js";
import { MemoryQuizStore } from "../store/MemoryQuizStore.js";
import { MemoryStore } from "../store/MemoryStore.js";

function makeQuizPayload(ownerKey = "owner_1234") {
  return {
    ownerKey,
    title: "Space Blast Trivia",
    questions: [
      {
        type: "mcq",
        text: "Which planet is closest to the Sun?",
        timeLimitS: 20,
        options: ["Mercury", "Venus", "Earth", "Mars"],
        correct: [0],
      },
      {
        type: "multi",
        text: "Pick the gas giants.",
        timeLimitS: 15,
        options: ["Jupiter", "Saturn", "Mars", "Venus"],
        correct: [0, 1],
      },
    ],
  };
}

describe("REST API: /health and /quizzes", () => {
  let app: Awaited<ReturnType<typeof buildServer>>["app"];

  beforeAll(async () => {
    const built = await buildServer({
      quizStore: new MemoryQuizStore(),
      roomStore: new MemoryStore(),
      logger: false,
      gcIntervalMs: 0,
    });
    app = built.app;
  });

  afterAll(async () => {
    await app.close();
  });

  it("GET /health returns ok", async () => {
    const res = await app.inject({ method: "GET", url: "/health" });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.status).toBe("ok");
    expect(body.service).toBe("QuizBlast");
    expect(typeof body.timestamp).toBe("number");
  });

  it("validates quiz creation payloads with Zod", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/quizzes",
      payload: {
        ownerKey: "owner_1234",
        title: "Bad Quiz",
        questions: [
          {
            type: "mcq",
            text: "Only one option?",
            timeLimitS: 200, // out of 5..120 range
            options: ["Only one"],
            correct: [5],
          },
        ],
      },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().code).toBe("invalid_payload");
  });

  it("supports full CRUD + list + duplicate scoped by ownerKey", async () => {
    // Create
    const createRes = await app.inject({
      method: "POST",
      url: "/quizzes",
      payload: makeQuizPayload("owner_1234"),
    });
    expect(createRes.statusCode).toBe(201);
    const created = createRes.json() as Quiz;
    expect(created.id).toMatch(/^quiz_/);
    expect(created.questions).toHaveLength(2);
    expect(created.questions[1]?.position).toBe(1);
    expect(created.questions[1]?.correct).toEqual([0, 1]);

    // List for owner
    const listRes = await app.inject({
      method: "GET",
      url: "/quizzes?ownerKey=owner_1234",
    });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json().quizzes).toHaveLength(1);

    // Another owner cannot read it
    const otherRes = await app.inject({
      method: "GET",
      url: `/quizzes/${created.id}?ownerKey=other_owner`,
    });
    expect(otherRes.statusCode).toBe(404);

    // Owner gets full quiz including correct answers
    const getRes = await app.inject({
      method: "GET",
      url: `/quizzes/${created.id}?ownerKey=owner_1234`,
    });
    expect(getRes.statusCode).toBe(200);
    expect(getRes.json().questions[0].correct).toEqual([0]);

    // Update title + replace questions
    const putRes = await app.inject({
      method: "PUT",
      url: `/quizzes/${created.id}`,
      payload: {
        ownerKey: "owner_1234",
        title: "Space Blast Remix",
        questions: [
          {
            type: "tf",
            text: "The Sun is a star.",
            timeLimitS: 10,
            options: ["True", "False"],
            correct: [0],
          },
        ],
      },
    });
    expect(putRes.statusCode).toBe(200);
    const updated = putRes.json() as Quiz;
    expect(updated.title).toBe("Space Blast Remix");
    expect(updated.questions).toHaveLength(1);
    expect(updated.questions[0]?.type).toBe("tf");

    // Duplicate
    const dupRes = await app.inject({
      method: "POST",
      url: `/quizzes/${created.id}/duplicate`,
      payload: { ownerKey: "owner_1234" },
    });
    expect(dupRes.statusCode).toBe(201);
    const duplicated = dupRes.json() as Quiz;
    expect(duplicated.id).not.toBe(created.id);
    expect(duplicated.title).toBe("Space Blast Remix (Copy)");

    // List now has 2
    const listRes2 = await app.inject({
      method: "GET",
      url: "/quizzes?ownerKey=owner_1234",
    });
    expect(listRes2.json().quizzes).toHaveLength(2);

    // Delete
    const delRes = await app.inject({
      method: "DELETE",
      url: `/quizzes/${created.id}?ownerKey=owner_1234`,
    });
    expect(delRes.statusCode).toBe(200);
    expect(delRes.json()).toEqual({ deleted: true });

    const afterDel = await app.inject({
      method: "GET",
      url: `/quizzes/${created.id}?ownerKey=owner_1234`,
    });
    expect(afterDel.statusCode).toBe(404);
  });

  it("GET /rooms/:code/check returns not-found shape for unknown codes and rejects malformed codes", async () => {
    const bad = await app.inject({ method: "GET", url: "/rooms/abc/check" });
    expect(bad.statusCode).toBe(400);

    const missing = await app.inject({ method: "GET", url: "/rooms/123456/check" });
    expect(missing.statusCode).toBe(200);
    expect(missing.json()).toEqual({ exists: false });
  });
});
