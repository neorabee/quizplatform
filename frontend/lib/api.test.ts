import { afterEach, describe, expect, it, vi } from "vitest";
import { getPublicQuiz, type ApiError } from "./api";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const legacyCopy = {
  id: "quiz_copy_1",
  ownerKey: "owner_test",
  title: "Legacy Quiz (Copy)",
  quizType: "trivia",
  genre: "general",
  isPublic: false,
  createdAt: "2026-01-01T00:00:00.000Z",
  questions: [
    {
      id: "q_copy_0",
      position: 0,
      type: "mcq",
      text: "What is 2 + 2?",
      imageUrl: null,
      timeLimitS: 20,
      options: ["3", "4", "5", "22"],
      correct: [1],
    },
  ],
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("getPublicQuiz legacy backend fallback", () => {
  it("falls back to duplicate + delete when GET detail route is missing", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/quizzes/public/quiz_legacy")) {
        return jsonResponse(
          {
            statusCode: 404,
            error: "Not Found",
            message: "Route GET:/quizzes/public/quiz_legacy?ownerKey=owner_test not found",
          },
          404,
        );
      }
      if (url.endsWith("/quizzes/quiz_legacy/duplicate") && init?.method === "POST") {
        return jsonResponse(legacyCopy, 201);
      }
      if (
        url.includes("/quizzes/quiz_copy_1?ownerKey=owner_test") &&
        init?.method === "DELETE"
      ) {
        return jsonResponse({ deleted: true });
      }
      throw new Error(`Unexpected fetch: ${init?.method ?? "GET"} ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const detail = await getPublicQuiz("quiz_legacy", "owner_test");
    expect(detail).toMatchObject({
      id: "quiz_legacy",
      title: "Legacy Quiz",
      questionCount: 1,
      viewCount: 0,
      likeCount: 0,
      liked: false,
    });
    expect(detail.questions).toHaveLength(1);
    expect(detail.questions[0]).not.toHaveProperty("correct");
    expect(detail.questions[0]?.options).toEqual(["3", "4", "5", "22"]);

    const methodsAndUrls = fetchMock.mock.calls.map(([url, init]) => ({
      method: init?.method ?? "GET",
      url: String(url),
    }));
    expect(methodsAndUrls).toHaveLength(3);
    expect(methodsAndUrls[0]?.url).toContain("/quizzes/public/quiz_legacy?ownerKey=owner_test");
    expect(methodsAndUrls[1]).toMatchObject({
      method: "POST",
      url: expect.stringContaining("/quizzes/quiz_legacy/duplicate"),
    });
    expect(methodsAndUrls[2]).toMatchObject({
      method: "DELETE",
      url: expect.stringContaining("/quizzes/quiz_copy_1?ownerKey=owner_test"),
    });
  });

  it("does not duplicate when the detail route exists and says quiz_not_found", async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({ code: "quiz_not_found", message: "Quiz not found" }, 404),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(getPublicQuiz("quiz_private", "owner_test")).rejects.toMatchObject({
      name: "ApiError",
      code: "quiz_not_found",
      status: 404,
    } satisfies Partial<ApiError>);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("uses the native detail route when available", async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({
        id: "quiz_modern",
        title: "Modern Quiz",
        quizType: "trivia",
        genre: "general",
        questionCount: 1,
        previewQuestion: "Ready?",
        viewCount: 7,
        likeCount: 2,
        liked: true,
        createdAt: "2026-01-01T00:00:00.000Z",
        questions: [
          {
            id: "q_modern",
            position: 0,
            type: "mcq",
            text: "Ready?",
            imageUrl: null,
            timeLimitS: 20,
            options: ["Yes", "No"],
          },
        ],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const detail = await getPublicQuiz("quiz_modern", "owner_test");
    expect(detail).toMatchObject({ id: "quiz_modern", viewCount: 7, liked: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
