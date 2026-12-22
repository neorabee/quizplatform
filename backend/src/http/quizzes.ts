import type { FastifyInstance, FastifyReply } from "fastify";
import {
  PublicQuizFilterSchema,
  QuizCreateSchema,
  QuizLikeRequestSchema,
  QuizUpdateSchema,
  type PublicQuizDetail,
  type PublicQuizListing,
  type Quiz,
  type QuizQuestion,
} from "@quizblast/shared";
import { resolveOptionalLikerKey, resolveOwnerKey } from "./auth.js";
import type { AuthStore } from "../store/AuthStore.js";
import type { QuizStore } from "../store/QuizStore.js";
import { TokenBucketLimiter, retryAfterSeconds } from "../rateLimit.js";

function rejectRateLimited(reply: FastifyReply, retryAfterMs: number, message: string) {
  return reply
    .header("Retry-After", String(retryAfterSeconds(retryAfterMs)))
    .code(429)
    .send({ code: "rate_limited", message });
}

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

function publicQuizListing(quiz: Quiz, liked: boolean): PublicQuizListing {
  return {
    id: quiz.id,
    title: quiz.title,
    quizType: quiz.quizType,
    genre: quiz.genre,
    questionCount: quiz.questions.length,
    previewQuestion: quiz.questions[0]?.text ?? "",
    viewCount: quiz.viewCount ?? 0,
    likeCount: quiz.likeCount ?? 0,
    liked,
    createdAt: quiz.createdAt,
  };
}

function publicQuizDetail(quiz: Quiz, liked: boolean): PublicQuizDetail {
  return {
    ...publicQuizListing(quiz, liked),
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

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

export async function registerQuizRoutes(
  app: FastifyInstance,
  quizStore: QuizStore,
  authStore: AuthStore,
): Promise<void> {
  const viewLimiter = new TokenBucketLimiter({
    capacity: 10,
    refillPerSecond: 10 / 60,
  });
  const viewIpLimiter = new TokenBucketLimiter({
    capacity: 30,
    refillPerSecond: 30 / 60,
  });
  const likeIpLimiter = new TokenBucketLimiter({
    capacity: 12,
    refillPerSecond: 12 / 60,
  });
  const likeQuizLimiter = new TokenBucketLimiter({
    capacity: 6,
    refillPerSecond: 6 / 60,
  });
  const createLimiter = new TokenBucketLimiter({
    capacity: 30,
    refillPerSecond: 30 / 60,
  });
  const clientIp = (request: { ip?: string; socket?: { remoteAddress?: string } }): string =>
    request.ip || request.socket?.remoteAddress || "unknown";

  app.post("/quizzes", async (request, reply) => {
    const body = asRecord(request.body);
    const ipDecision = createLimiter.consume(`create:${clientIp(request)}`);
    if (!ipDecision.allowed) {
      return rejectRateLimited(
        reply,
        ipDecision.retryAfterMs,
        "You're creating quizzes very quickly. Wait a moment and try again.",
      );
    }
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
    const viewer = await resolveOptionalLikerKey(request, authStore, query.ownerKey);
    if (!viewer.ok) {
      return reply.code(viewer.status).send({ code: viewer.code, message: viewer.message });
    }
    const quizzes = await quizStore.listPublic(parsedFilter.data);
    const likedIds = viewer.likerKey
      ? await quizStore.getLikedQuizIds(
          viewer.likerKey,
          quizzes.map((quiz) => quiz.id),
        )
      : new Set<string>();
    return reply.send({
      quizzes: quizzes.map((quiz) => publicQuizListing(quiz, likedIds.has(quiz.id))),
    });
  });

  app.get("/quizzes/public/:id", async (request, reply) => {
    const params = asRecord(request.params) as { id?: string };
    if (!params.id) {
      return reply.code(400).send({ code: "invalid_id", message: "Quiz id required" });
    }
    const query = asRecord(request.query);
    const viewer = await resolveOptionalLikerKey(request, authStore, query.ownerKey);
    if (!viewer.ok) {
      return reply.code(viewer.status).send({ code: viewer.code, message: viewer.message });
    }
    const quiz = await quizStore.get(params.id);
    if (!quiz || !quiz.isPublic) {
      return reply.code(404).send({ code: "quiz_not_found", message: "Quiz not found" });
    }
    const liked = viewer.likerKey
      ? (await quizStore.getLikedQuizIds(viewer.likerKey, [quiz.id])).has(quiz.id)
      : false;
    return reply.send(publicQuizDetail(quiz, liked));
  });

  app.post("/quizzes/:id/view", async (request, reply) => {
    const params = asRecord(request.params) as { id?: string };
    if (!params.id) {
      return reply.code(400).send({ code: "invalid_id", message: "Quiz id required" });
    }
    const viewDecision = viewLimiter.consume(`view:${clientIp(request)}:${params.id}`);
    const viewIpDecision = viewIpLimiter.consume(`view-ip:${clientIp(request)}`);
    if (!viewDecision.allowed || !viewIpDecision.allowed) {
      return rejectRateLimited(
        reply,
        Math.max(viewDecision.retryAfterMs, viewIpDecision.retryAfterMs),
        "Too many quiz views right now. Wait a moment and try again.",
      );
    }
    const viewCount = await quizStore.incrementView(params.id);
    if (viewCount === undefined) {
      return reply.code(404).send({ code: "quiz_not_found", message: "Quiz not found" });
    }
    return reply.send({ viewCount });
  });

  app.put("/quizzes/:id/like", async (request, reply) => {
    const params = asRecord(request.params) as { id?: string };
    if (!params.id) {
      return reply.code(400).send({ code: "invalid_id", message: "Quiz id required" });
    }
    const ip = clientIp(request);
    const ipDecision = likeIpLimiter.consume(`like-ip:${ip}`);
    if (!ipDecision.allowed) {
      return rejectRateLimited(
        reply,
        ipDecision.retryAfterMs,
        "Too many like updates right now. Wait a moment and try again.",
      );
    }
    const quizDecision = likeQuizLimiter.consume(`like-quiz:${ip}:${params.id}`);
    if (!quizDecision.allowed) {
      return rejectRateLimited(
        reply,
        quizDecision.retryAfterMs,
        "Slow down on likes for this quiz. Try again shortly.",
      );
    }
    const body = asRecord(request.body);
    const owner = await resolveOwnerKey(request, authStore, body.ownerKey);
    if (!owner.ok) {
      return reply.code(owner.status).send({ code: owner.code, message: owner.message });
    }
    const parsed = QuizLikeRequestSchema.safeParse(body);
    if (!parsed.success) {
      return reply.code(400).send({
        code: "invalid_payload",
        message: parsed.error.issues[0]?.message ?? "Invalid like payload",
      });
    }
    const result = await quizStore.setLike(params.id, owner.ownerKey, parsed.data.liked);
    if (!result) {
      return reply.code(404).send({ code: "quiz_not_found", message: "Quiz not found" });
    }
    return reply.send(result);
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
