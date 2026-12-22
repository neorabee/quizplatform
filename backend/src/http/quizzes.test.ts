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
    expect(body.service).toBe("QuizMeUp");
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
    expect(created.quizType).toBe("trivia");
    expect(created.genre).toBe("general");
    expect(created.isPublic).toBe(false);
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

  it("supports the public quiz catalog with type and genre filters plus public copies", async () => {
    const privateRes = await app.inject({
      method: "POST",
      url: "/quizzes",
      payload: {
        ...makeQuizPayload("owner_catalog"),
        title: "Private Politics",
        quizType: "exam",
        genre: "politics",
        isPublic: false,
      },
    });
    expect(privateRes.statusCode).toBe(201);
    const privateQuiz = privateRes.json() as Quiz;

    const publicRes = await app.inject({
      method: "POST",
      url: "/quizzes",
      payload: {
        ...makeQuizPayload("owner_catalog"),
        title: "Public Science",
        quizType: "speedrun",
        genre: "science",
        isPublic: true,
      },
    });
    expect(publicRes.statusCode).toBe(201);
    const publicQuiz = publicRes.json() as Quiz;

    const allPublic = await app.inject({ method: "GET", url: "/quizzes/public" });
    expect(allPublic.statusCode).toBe(200);
    const publicList = allPublic.json().quizzes as Array<Record<string, unknown>>;
    expect(publicList).toHaveLength(1);
    expect(publicList[0]).toMatchObject({
      id: publicQuiz.id,
      title: "Public Science",
      quizType: "speedrun",
      genre: "science",
      questionCount: 2,
      previewQuestion: "Which planet is closest to the Sun?",
    });
    expect(publicList[0]).not.toHaveProperty("ownerKey");
    expect(publicList[0]).not.toHaveProperty("questions");

    const filteredScience = await app.inject({
      method: "GET",
      url: "/quizzes/public?quizType=speedrun&genre=science",
    });
    expect(filteredScience.json().quizzes).toHaveLength(1);

    const filteredPolitics = await app.inject({
      method: "GET",
      url: "/quizzes/public?genre=politics",
    });
    expect(filteredPolitics.json().quizzes).toHaveLength(0);

    const invalidFilter = await app.inject({
      method: "GET",
      url: "/quizzes/public?genre=not-a-genre",
    });
    expect(invalidFilter.statusCode).toBe(400);
    expect(invalidFilter.json().code).toBe("invalid_filter");

    const publishRes = await app.inject({
      method: "PUT",
      url: `/quizzes/${privateQuiz.id}`,
      payload: { ownerKey: "owner_catalog", isPublic: true },
    });
    expect(publishRes.statusCode).toBe(200);
    const published = publishRes.json() as Quiz;
    expect(published.isPublic).toBe(true);
    expect(published.quizType).toBe("exam");
    expect(published.genre).toBe("politics");

    const filteredPoliticsAfter = await app.inject({
      method: "GET",
      url: "/quizzes/public?genre=politics&quizType=exam",
    });
    expect(filteredPoliticsAfter.json().quizzes).toHaveLength(1);

    const copyRes = await app.inject({
      method: "POST",
      url: `/quizzes/${publicQuiz.id}/duplicate`,
      payload: { ownerKey: "owner_copy" },
    });
    expect(copyRes.statusCode).toBe(201);
    const copy = copyRes.json() as Quiz;
    expect(copy.ownerKey).toBe("owner_copy");
    expect(copy.isPublic).toBe(false);
    expect(copy.quizType).toBe("speedrun");
    expect(copy.genre).toBe("science");

    const stillPrivateRes = await app.inject({
      method: "POST",
      url: "/quizzes",
      payload: {
        ...makeQuizPayload("owner_catalog"),
        title: "Still Private",
        isPublic: false,
      },
    });
    expect(stillPrivateRes.statusCode).toBe(201);
    const stillPrivate = stillPrivateRes.json() as Quiz;

    const privateCopyRes = await app.inject({
      method: "POST",
      url: `/quizzes/${stillPrivate.id}/duplicate`,
      payload: { ownerKey: "owner_other" },
    });
    expect(privateCopyRes.statusCode).toBe(404);
  });

  it("tracks total public views and deduplicated likes for signed-in and guest viewers", async () => {
    const publicRes = await app.inject({
      method: "POST",
      url: "/quizzes",
      payload: {
        ...makeQuizPayload("owner_engagement"),
        title: "Engagement Quiz",
        genre: "politics",
        isPublic: true,
      },
    });
    expect(publicRes.statusCode).toBe(201);
    const publicQuiz = publicRes.json() as Quiz;
    expect(publicQuiz.viewCount).toBe(0);
    expect(publicQuiz.likeCount).toBe(0);

    const privateRes = await app.inject({
      method: "POST",
      url: "/quizzes",
      payload: {
        ...makeQuizPayload("owner_engagement"),
        title: "Private Engagement Quiz",
        isPublic: false,
      },
    });
    expect(privateRes.statusCode).toBe(201);
    const privateQuiz = privateRes.json() as Quiz;

    const detailRes = await app.inject({
      method: "GET",
      url: `/quizzes/public/${publicQuiz.id}?ownerKey=viewer_guest`,
    });
    expect(detailRes.statusCode).toBe(200);
    const detail = detailRes.json();
    expect(detail).toMatchObject({
      id: publicQuiz.id,
      viewCount: 0,
      likeCount: 0,
      liked: false,
    });
    expect(detail.questions).toHaveLength(2);
    expect(detail.questions[0]).not.toHaveProperty("correct");

    const firstView = await app.inject({
      method: "POST",
      url: `/quizzes/${publicQuiz.id}/view`,
    });
    expect(firstView.statusCode).toBe(200);
    expect(firstView.json()).toEqual({ viewCount: 1 });

    const secondView = await app.inject({
      method: "POST",
      url: `/quizzes/${publicQuiz.id}/view`,
    });
    expect(secondView.json()).toEqual({ viewCount: 2 });

    const privateView = await app.inject({
      method: "POST",
      url: `/quizzes/${privateQuiz.id}/view`,
    });
    expect(privateView.statusCode).toBe(404);

    const likeRes = await app.inject({
      method: "PUT",
      url: `/quizzes/${publicQuiz.id}/like`,
      payload: { liked: true, ownerKey: "viewer_guest" },
    });
    expect(likeRes.statusCode).toBe(200);
    expect(likeRes.json()).toEqual({ liked: true, likeCount: 1 });

    const likeAgain = await app.inject({
      method: "PUT",
      url: `/quizzes/${publicQuiz.id}/like`,
      payload: { liked: true, ownerKey: "viewer_guest" },
    });
    expect(likeAgain.json()).toEqual({ liked: true, likeCount: 1 });

    const otherLike = await app.inject({
      method: "PUT",
      url: `/quizzes/${publicQuiz.id}/like`,
      payload: { liked: true, ownerKey: "viewer_other" },
    });
    expect(otherLike.json()).toEqual({ liked: true, likeCount: 2 });

    const listForLiker = await app.inject({
      method: "GET",
      url: "/quizzes/public?ownerKey=viewer_guest",
    });
    const listedForLiker = listForLiker
      .json()
      .quizzes.find((quiz: { id: string }) => quiz.id === publicQuiz.id);
    expect(listedForLiker).toMatchObject({
      viewCount: 2,
      likeCount: 2,
      liked: true,
    });

    const listForOther = await app.inject({
      method: "GET",
      url: "/quizzes/public?ownerKey=viewer_other_two",
    });
    const listedForOther = listForOther
      .json()
      .quizzes.find((quiz: { id: string }) => quiz.id === publicQuiz.id);
    expect(listedForOther).toMatchObject({
      viewCount: 2,
      likeCount: 2,
      liked: false,
    });

    const unlikeRes = await app.inject({
      method: "PUT",
      url: `/quizzes/${publicQuiz.id}/like`,
      payload: { liked: false, ownerKey: "viewer_guest" },
    });
    expect(unlikeRes.json()).toEqual({ liked: false, likeCount: 1 });

    const privateLike = await app.inject({
      method: "PUT",
      url: `/quizzes/${privateQuiz.id}/like`,
      payload: { liked: true, ownerKey: "viewer_guest" },
    });
    expect(privateLike.statusCode).toBe(404);

    const loginRes = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { username: "Engagement Liker", password: "quizpass123" },
    });
    expect(loginRes.statusCode).toBe(200);
    const token = loginRes.json().token as string;

    const signedInLike = await app.inject({
      method: "PUT",
      url: `/quizzes/${publicQuiz.id}/like`,
      headers: { authorization: `Bearer ${token}` },
      payload: { liked: true },
    });
    expect(signedInLike.statusCode).toBe(200);
    expect(signedInLike.json()).toEqual({ liked: true, likeCount: 2 });

    const signedInList = await app.inject({
      method: "GET",
      url: "/quizzes/public",
      headers: { authorization: `Bearer ${token}` },
    });
    const signedInListing = signedInList
      .json()
      .quizzes.find((quiz: { id: string }) => quiz.id === publicQuiz.id);
    expect(signedInListing).toMatchObject({ liked: true, likeCount: 2 });
  });

  it("rate-limits public view and like spam", async () => {
    const publicRes = await app.inject({
      method: "POST",
      url: "/quizzes",
      payload: {
        ...makeQuizPayload("owner_rate_limit"),
        title: "Rate Limited Engagement",
        isPublic: true,
      },
    });
    expect(publicRes.statusCode).toBe(201);
    const quiz = publicRes.json() as Quiz;

    const viewStatuses: number[] = [];
    for (let i = 0; i < 15; i++) {
      const res = await app.inject({
        method: "POST",
        url: `/quizzes/${quiz.id}/view`,
        remoteAddress: "203.0.113.30",
      });
      viewStatuses.push(res.statusCode);
    }
    expect(viewStatuses).toContain(429);
    expect(viewStatuses[0]).toBe(200);

    const likeStatuses: number[] = [];
    for (let i = 0; i < 12; i++) {
      const res = await app.inject({
        method: "PUT",
        url: `/quizzes/${quiz.id}/like`,
        remoteAddress: "203.0.113.31",
        payload: { liked: i % 2 === 0, ownerKey: `spam_liker_${i}` },
      });
      likeStatuses.push(res.statusCode);
    }
    expect(likeStatuses).toContain(429);
    expect(likeStatuses[0]).toBe(200);
  });

  it("rate-limits room code checks per IP", async () => {
    const ip = "203.0.113.40";
    let saw429 = false;
    for (let i = 0; i < 65; i++) {
      const res = await app.inject({
        method: "GET",
        url: `/rooms/${String(100000 + i)}/check`,
        remoteAddress: ip,
      });
      if (res.statusCode === 429) {
        expect(res.headers["retry-after"]).toBeDefined();
        saw429 = true;
        break;
      }
      expect(res.statusCode).toBe(200);
    }
    expect(saw429).toBe(true);
  });

  it("GET /rooms/:code/check returns not-found shape for unknown codes and rejects malformed codes", async () => {
    const bad = await app.inject({ method: "GET", url: "/rooms/abc/check" });
    expect(bad.statusCode).toBe(400);

    const missing = await app.inject({ method: "GET", url: "/rooms/123456/check" });
    expect(missing.statusCode).toBe(200);
    expect(missing.json()).toEqual({ exists: false });
  });
});
