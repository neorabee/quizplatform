import type { FastifyInstance } from "fastify";
import {
  AdminUsersResponseSchema,
  PublicQuizListResponseSchema,
  QuizSchema,
  QuizUpdateSchema,
  type PublicQuizListing,
  type Quiz,
} from "@quizblast/shared";
import type { AuthStore } from "../store/AuthStore.js";
import type { QuizStore } from "../store/QuizStore.js";
import { requireAdmin } from "./auth.js";

export const DEFAULT_ADMIN_USERNAME = "Rabee";
export const DEFAULT_ADMIN_PASSWORD = "ir0cks123";

export function getAdminSeed(): { username: string; password: string } {
  return {
    username: process.env.ADMIN_USERNAME?.trim() || DEFAULT_ADMIN_USERNAME,
    password: process.env.ADMIN_PASSWORD || DEFAULT_ADMIN_PASSWORD,
  };
}

function toAdminPublicListing(quiz: Quiz): PublicQuizListing {
  return {
    id: quiz.id,
    title: quiz.title,
    quizType: quiz.quizType,
    genre: quiz.genre,
    questionCount: quiz.questions.length,
    previewQuestion: quiz.questions[0]?.text ?? "",
    viewCount: quiz.viewCount ?? 0,
    likeCount: quiz.likeCount ?? 0,
    liked: false,
    createdAt: quiz.createdAt,
  };
}

export async function registerAdminRoutes(
  app: FastifyInstance,
  authStore: AuthStore,
  quizStore: QuizStore,
): Promise<void> {
  app.get("/admin/users", async (request, reply) => {
    const admin = await requireAdmin(request, authStore);
    if (!admin.ok) {
      return reply.code(admin.status).send({ code: admin.code, message: admin.message });
    }
    const users = await authStore.listUsers();
    return reply.send(AdminUsersResponseSchema.parse({ users }));
  });

  app.get("/admin/quizzes", async (request, reply) => {
    const admin = await requireAdmin(request, authStore);
    if (!admin.ok) {
      return reply.code(admin.status).send({ code: admin.code, message: admin.message });
    }
    const quizzes = await quizStore.listPublic();
    return reply.send(
      PublicQuizListResponseSchema.parse({ quizzes: quizzes.map(toAdminPublicListing) }),
    );
  });

  app.get("/admin/quizzes/:id", async (request, reply) => {
    const admin = await requireAdmin(request, authStore);
    if (!admin.ok) {
      return reply.code(admin.status).send({ code: admin.code, message: admin.message });
    }
    const params = request.params as { id?: string };
    if (!params.id) {
      return reply.code(400).send({ code: "invalid_id", message: "Quiz id required" });
    }
    const quiz = await quizStore.get(params.id);
    if (!quiz || !quiz.isPublic) {
      return reply.code(404).send({ code: "quiz_not_found", message: "Public quiz not found" });
    }
    return reply.send(QuizSchema.parse(quiz));
  });

  app.put("/admin/quizzes/:id", async (request, reply) => {
    const admin = await requireAdmin(request, authStore);
    if (!admin.ok) {
      return reply.code(admin.status).send({ code: admin.code, message: admin.message });
    }
    const params = request.params as { id?: string };
    if (!params.id) {
      return reply.code(400).send({ code: "invalid_id", message: "Quiz id required" });
    }
    const parsed = QuizUpdateSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send({
        code: "invalid_payload",
        message: parsed.error.issues[0]?.message ?? "Invalid quiz payload",
      });
    }
    const quiz = await quizStore.get(params.id);
    if (!quiz || !quiz.isPublic) {
      return reply.code(404).send({ code: "quiz_not_found", message: "Public quiz not found" });
    }
    const updated = await quizStore.update(quiz.id, quiz.ownerKey, parsed.data);
    if (!updated) {
      return reply.code(404).send({ code: "quiz_not_found", message: "Public quiz not found" });
    }
    return reply.send(QuizSchema.parse(updated));
  });

  app.delete("/admin/quizzes/:id", async (request, reply) => {
    const admin = await requireAdmin(request, authStore);
    if (!admin.ok) {
      return reply.code(admin.status).send({ code: admin.code, message: admin.message });
    }
    const params = request.params as { id?: string };
    if (!params.id) {
      return reply.code(400).send({ code: "invalid_id", message: "Quiz id required" });
    }
    const quiz = await quizStore.get(params.id);
    if (!quiz || !quiz.isPublic) {
      return reply.code(404).send({ code: "quiz_not_found", message: "Public quiz not found" });
    }
    const deleted = await quizStore.delete(quiz.id, quiz.ownerKey);
    if (!deleted) {
      return reply.code(404).send({ code: "quiz_not_found", message: "Public quiz not found" });
    }
    return reply.send({ deleted: true });
  });
}
