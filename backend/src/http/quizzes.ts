import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  QuizCreateSchema,
  QuizUpdateSchema,
  type Quiz,
  type QuizQuestion,
} from "@quizblast/shared";
import type { QuizStore } from "../store/QuizStore.js";

const OwnerKeyQuerySchema = z.object({
  ownerKey: z.string().trim().min(4).max(128),
});

const DuplicateBodySchema = z.object({
  ownerKey: z.string().trim().min(4).max(128),
});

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

export async function registerQuizRoutes(
  app: FastifyInstance,
  quizStore: QuizStore,
): Promise<void> {
  app.post("/quizzes", async (request, reply) => {
    const parsed = QuizCreateSchema.safeParse(request.body);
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
    const parsed = OwnerKeyQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      return reply.code(400).send({
        code: "owner_key_required",
        message: "ownerKey query parameter is required",
      });
    }
    const quizzes = await quizStore.listByOwner(parsed.data.ownerKey);
    return reply.send({ quizzes });
  });

  app.get("/quizzes/:id", async (request, reply) => {
    const params = request.params as { id?: string };
    const parsed = OwnerKeyQuerySchema.safeParse(request.query);
    if (!params.id) {
      return reply.code(400).send({ code: "invalid_id", message: "Quiz id required" });
    }
    if (!parsed.success) {
      return reply.code(400).send({
        code: "owner_key_required",
        message: "ownerKey query parameter is required",
      });
    }
    const quiz = await quizStore.getForOwner(params.id, parsed.data.ownerKey);
    if (!quiz) {
      return reply.code(404).send({ code: "quiz_not_found", message: "Quiz not found" });
    }
    return reply.send(quiz);
  });

  app.put("/quizzes/:id", async (request, reply) => {
    const params = request.params as { id?: string };
    if (!params.id) {
      return reply.code(400).send({ code: "invalid_id", message: "Quiz id required" });
    }
    const body =
      request.body && typeof request.body === "object"
        ? (request.body as Record<string, unknown>)
        : {};
    const ownerKeyRaw =
      (body.ownerKey as string | undefined) ??
      (request.query && typeof request.query === "object"
        ? (request.query as Record<string, unknown>).ownerKey
        : undefined);

    const ownerParsed = z.string().trim().min(4).max(128).safeParse(ownerKeyRaw);
    if (!ownerParsed.success) {
      return reply.code(400).send({
        code: "owner_key_required",
        message: "ownerKey is required",
      });
    }

    const { ownerKey: _ownerKey, ...rest } = body;
    const parsed = QuizUpdateSchema.safeParse(rest);
    if (!parsed.success) {
      return reply.code(400).send({
        code: "invalid_payload",
        message: parsed.error.issues[0]?.message ?? "Invalid quiz payload",
      });
    }

    const updated = await quizStore.update(params.id, ownerParsed.data, parsed.data);
    if (!updated) {
      return reply.code(404).send({ code: "quiz_not_found", message: "Quiz not found" });
    }
    return reply.send(updated);
  });

  app.delete("/quizzes/:id", async (request, reply) => {
    const params = request.params as { id?: string };
    const parsed = OwnerKeyQuerySchema.safeParse(request.query);
    if (!params.id) {
      return reply.code(400).send({ code: "invalid_id", message: "Quiz id required" });
    }
    if (!parsed.success) {
      return reply.code(400).send({
        code: "owner_key_required",
        message: "ownerKey query parameter is required",
      });
    }
    const deleted = await quizStore.delete(params.id, parsed.data.ownerKey);
    if (!deleted) {
      return reply.code(404).send({ code: "quiz_not_found", message: "Quiz not found" });
    }
    return reply.send({ deleted: true });
  });

  app.post("/quizzes/:id/duplicate", async (request, reply) => {
    const params = request.params as { id?: string };
    if (!params.id) {
      return reply.code(400).send({ code: "invalid_id", message: "Quiz id required" });
    }
    const parsed = DuplicateBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        code: "owner_key_required",
        message: "ownerKey is required",
      });
    }
    const copy = await quizStore.duplicate(params.id, parsed.data.ownerKey);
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
