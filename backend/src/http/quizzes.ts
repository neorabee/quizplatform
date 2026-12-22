import type { FastifyInstance } from "fastify";
import {
  PublicQuizFilterSchema,
  QuizCreateSchema,
  QuizUpdateSchema,
  type PublicQuizListing,
  type Quiz,
  type QuizQuestion,
} from "@quizblast/shared";
import { resolveOwnerKey } from "./auth.js";
import type { AuthStore } from "../store/AuthStore.js";
import type { QuizStore } from "../store/QuizStore.js";

function publicQuizView(quiz: Quiz) {
  // Strip correct answers from list endpoints where owner editing isn't needed
  return {
    ...quiz,
    questions: quiz.questions.map((q) => ({
      id: q.id,
      position: q.position,
      type: q.type,
      text: q.text,
      imageUrl: q.imageUrl,
      timeLimitS: q.timeLimitS,
      options: q.options,
    })),
  };
}

function publicQuizListing(quiz: Quiz): PublicQuizListing {
  return {
    id: quiz.id,
    title: quiz.title,
    quizType: quiz.quizType,
    genre: quiz.genre,
    questionCount: quiz.questions.length,
    previewQuestion: quiz.questions[0]?.text ?? "",
    createdAt: quiz.createdAt,
  };
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

export async function registerQuizRoutes(
  app: FastifyInstance,
  quizStore: QuizStore,
  authStore: AuthStore,
): Promise<void> {
  app.post("/quizzes", async (request, reply) => {
    const body = asRecord(request.body);
    const owner = await resolveOwnerKey(request, authStore, body.ownerKey);
    if (!owner.ok) {
      return reply.code(owner.status).send({ code: owner.code, message: owner.message });
    }

    const parsed = QuizCreateSchema.safeParse({ ...body, ownerKey: owner.ownerKey });
    if (!parsed.success) {
      return reply.code(400).send({
        code: "invalid_payload",
        message: parsed.error.issues[0]?.message ?? "Invalid quiz payload",
      });
    }
    const quiz = await quizStore.create(parsed.data);
    return reply.code(201).send(quiz);
  });

  app.get("/quizzes", async (request, reply) => {
    const query = asRecord(request.query);
    const owner = await resolveOwnerKey(request, authStore, query.ownerKey);
    if (!owner.ok) {
      return reply.code(owner.status).send({ code: owner.code, message: owner.message });
    }
    const quizzes = await quizStore.listByOwner(owner.ownerKey);
    return reply.send({ quizzes });
  });

  app.get("/quizzes/public", async (request, reply) => {
    const query = asRecord(request.query);
    const parsedFilter = PublicQuizFilterSchema.safeParse({
      quizType: typeof query.quizType === "string" && query.quizType ? query.quizType : undefined,
      genre: typeof query.genre === "string" && query.genre ? query.genre : undefined,
    });
    if (!parsedFilter.success) {
      return reply.code(400).send({
        code: "invalid_filter",
        message: parsedFilter.error.issues[0]?.message ?? "Invalid quiz filter.",
      });
    }
    const quizzes = await quizStore.listPublic(parsedFilter.data);
    return reply.send({ quizzes: quizzes.map(publicQuizListing) });
  });

  app.get("/quizzes/:id", async (request, reply) => {
    const params = asRecord(request.params) as { id?: string };
    if (!params.id) {
      return reply.code(400).send({ code: "invalid_id", message: "Quiz id required" });
    }
    const query = asRecord(request.query);
    const owner = await resolveOwnerKey(request, authStore, query.ownerKey);
    if (!owner.ok) {
      return reply.code(owner.status).send({ code: owner.code, message: owner.message });
    }
    const quiz = await quizStore.getForOwner(params.id, owner.ownerKey);
    if (!quiz) {
      return reply.code(404).send({ code: "quiz_not_found", message: "Quiz not found" });
    }
    return reply.send(quiz);
  });

  app.put("/quizzes/:id", async (request, reply) => {
    const params = asRecord(request.params) as { id?: string };
    if (!params.id) {
      return reply.code(400).send({ code: "invalid_id", message: "Quiz id required" });
    }
    const body = asRecord(request.body);
    const query = asRecord(request.query);
    const owner = await resolveOwnerKey(request, authStore, body.ownerKey ?? query.ownerKey);
    if (!owner.ok) {
      return reply.code(owner.status).send({ code: owner.code, message: owner.message });
    }

    const { ownerKey: _ownerKey, ...rest } = body;
    const parsed = QuizUpdateSchema.safeParse(rest);
    if (!parsed.success) {
      return reply.code(400).send({
        code: "invalid_payload",
        message: parsed.error.issues[0]?.message ?? "Invalid quiz payload",
      });
    }

    const updated = await quizStore.update(params.id, owner.ownerKey, parsed.data);
    if (!updated) {
      return reply.code(404).send({ code: "quiz_not_found", message: "Quiz not found" });
    }
    return reply.send(updated);
  });

  app.delete("/quizzes/:id", async (request, reply) => {
    const params = asRecord(request.params) as { id?: string };
    if (!params.id) {
      return reply.code(400).send({ code: "invalid_id", message: "Quiz id required" });
    }
    const query = asRecord(request.query);
    const owner = await resolveOwnerKey(request, authStore, query.ownerKey);
    if (!owner.ok) {
      return reply.code(owner.status).send({ code: owner.code, message: owner.message });
    }
    const deleted = await quizStore.delete(params.id, owner.ownerKey);
    if (!deleted) {
      return reply.code(404).send({ code: "quiz_not_found", message: "Quiz not found" });
    }
    return reply.send({ deleted: true });
  });

  app.post("/quizzes/:id/duplicate", async (request, reply) => {
    const params = asRecord(request.params) as { id?: string };
    if (!params.id) {
      return reply.code(400).send({ code: "invalid_id", message: "Quiz id required" });
    }
    const body = asRecord(request.body);
    const owner = await resolveOwnerKey(request, authStore, body.ownerKey);
    if (!owner.ok) {
      return reply.code(owner.status).send({ code: owner.code, message: owner.message });
    }
    const copy = await quizStore.duplicate(params.id, owner.ownerKey, { allowPublic: true });
    if (!copy) {
      return reply.code(404).send({ code: "quiz_not_found", message: "Quiz not found" });
    }
    return reply.code(201).send(copy);
  });

  // Lightweight preview helper used by creator's live player preview
  app.post("/quizzes/preview", async (request, reply) => {
    const body = request.body as { questions?: QuizQuestion[] } | undefined;
    const questions = Array.isArray(body?.questions) ? body.questions : [];
    return reply.send({ questions: questions.map((q) => ({ ...q, correct: undefined })) });
  });
}

export { publicQuizView };
