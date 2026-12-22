import { describe, expect, it } from "vitest";
import {
  PublicQuizDetailSchema,
  PublicQuizListResponseSchema,
  QuizSchema,
} from "./schemas.js";

describe("public quiz schema backward compatibility", () => {
  const legacyListing = {
    id: "quiz_legacy",
    title: "Legacy Catalog Quiz",
    quizType: "trivia",
    genre: "general",
    questionCount: 1,
    previewQuestion: "Ready?",
    createdAt: "2026-01-01T00:00:00.000Z",
  };

  it("defaults missing viewCount, likeCount and liked fields on list responses", () => {
    const parsed = PublicQuizListResponseSchema.parse({ quizzes: [legacyListing] });
    expect(parsed.quizzes[0]).toMatchObject({
      id: "quiz_legacy",
      viewCount: 0,
      likeCount: 0,
      liked: false,
    });
  });

  it("defaults missing analytics fields on detail responses", () => {
    const parsed = PublicQuizDetailSchema.parse({
      ...legacyListing,
      questions: [
        {
          id: "q0",
          position: 0,
          type: "mcq",
          text: "Ready?",
          imageUrl: null,
          timeLimitS: 20,
          options: ["Yes", "No"],
        },
      ],
    });
    expect(parsed).toMatchObject({ viewCount: 0, likeCount: 0, liked: false });
    expect(parsed.questions).toHaveLength(1);
  });

  it("defaults missing view/like counters on legacy owner quiz payloads", () => {
    const parsed = QuizSchema.parse({
      id: "quiz_legacy",
      ownerKey: "owner_legacy",
      title: "Legacy Quiz",
      quizType: "trivia",
      genre: "general",
      isPublic: false,
      createdAt: "2026-01-01T00:00:00.000Z",
      questions: [],
    });
    expect(parsed).toMatchObject({ viewCount: 0, likeCount: 0 });
  });
});
