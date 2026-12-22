import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type {
  PublicQuizFilter,
  Quiz,
  QuizCreateInput,
  QuizLikeResponse,
  QuizQuestion,
  QuizQuestionInput,
  QuizUpdateInput,
} from "@quizblast/shared";
import type { DrizzleDb } from "../db/client.js";
import { questions, quizLikes, quizzes } from "../db/schema.js";
import type { DuplicateQuizOptions, QuizStore } from "./QuizStore.js";

function toQuestionRows(
  quizId: string,
  inputs: QuizQuestionInput[],
  existingIds?: Map<number, string>,
): Array<typeof questions.$inferInsert> {
  return inputs.map((q, idx) => ({
    id: q.id ?? existingIds?.get(idx) ?? `q_${randomUUID().slice(0, 8)}`,
    quizId,
    position: idx,
    type: q.type,
    text: q.text,
    imageUrl: q.imageUrl ?? null,
    timeLimitS: q.timeLimitS,
    options: [...q.options],
    correct: Array.from(new Set(q.correct)).sort((a, b) => a - b),
  }));
}

function mapRowsToQuiz(
  quizRow: typeof quizzes.$inferSelect,
  questionRows: Array<typeof questions.$inferSelect>,
): Quiz {
  const mappedQuestions: QuizQuestion[] = questionRows
    .slice()
    .sort((a, b) => a.position - b.position)
    .map((q) => ({
      id: q.id,
      position: q.position,
      type: q.type as QuizQuestion["type"],
      text: q.text,
      imageUrl: q.imageUrl,
      timeLimitS: q.timeLimitS,
      options: q.options,
      correct: q.correct,
    }));

  return {
    id: quizRow.id,
    ownerKey: quizRow.ownerKey,
    title: quizRow.title,
    quizType: quizRow.quizType as Quiz["quizType"],
    genre: quizRow.genre as Quiz["genre"],
    isPublic: quizRow.isPublic,
    viewCount: quizRow.viewCount,
    likeCount: quizRow.likeCount,
    createdAt: quizRow.createdAt.toISOString(),
    questions: mappedQuestions,
  };
}

export class PostgresQuizStore implements QuizStore {
  constructor(private readonly db: DrizzleDb) {}

  private async loadQuestions(quizId: string) {
    return this.db
      .select()
      .from(questions)
      .where(eq(questions.quizId, quizId))
      .orderBy(asc(questions.position));
  }

  async create(input: QuizCreateInput): Promise<Quiz> {
    const id = `quiz_${randomUUID()}`;
    const now = new Date();

    const quiz = await this.db.transaction(async (tx) => {
      const [quizRow] = await tx
        .insert(quizzes)
        .values({
          id,
          ownerKey: input.ownerKey,
          title: input.title,
          quizType: input.quizType,
          genre: input.genre,
          isPublic: input.isPublic,
          viewCount: 0,
          likeCount: 0,
          createdAt: now,
        })
        .returning();

      const rows = toQuestionRows(id, input.questions);
      if (rows.length > 0) {
        await tx.insert(questions).values(rows);
      }
      const questionRows = await tx
        .select()
        .from(questions)
        .where(eq(questions.quizId, id))
        .orderBy(asc(questions.position));
      return mapRowsToQuiz(quizRow!, questionRows);
    });

    return quiz;
  }

  async get(id: string): Promise<Quiz | undefined> {
    const [quizRow] = await this.db.select().from(quizzes).where(eq(quizzes.id, id)).limit(1);
    if (!quizRow) return undefined;
    const questionRows = await this.loadQuestions(id);
    return mapRowsToQuiz(quizRow, questionRows);
  }

  async getForOwner(id: string, ownerKey: string): Promise<Quiz | undefined> {
    const [quizRow] = await this.db
      .select()
      .from(quizzes)
      .where(and(eq(quizzes.id, id), eq(quizzes.ownerKey, ownerKey)))
      .limit(1);
    if (!quizRow) return undefined;
    const questionRows = await this.loadQuestions(id);
    return mapRowsToQuiz(quizRow, questionRows);
  }

  async listByOwner(ownerKey: string): Promise<Quiz[]> {
    const quizRows = await this.db.select().from(quizzes).where(eq(quizzes.ownerKey, ownerKey));
    if (quizRows.length === 0) return [];

    quizRows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    const ids = quizRows.map((q) => q.id);
    const questionRows = await this.db
      .select()
      .from(questions)
      .where(inArray(questions.quizId, ids))
      .orderBy(asc(questions.position));

    const byQuiz = new Map<string, Array<typeof questions.$inferSelect>>();
    for (const row of questionRows) {
      const list = byQuiz.get(row.quizId) ?? [];
      list.push(row);
      byQuiz.set(row.quizId, list);
    }

    return quizRows.map((quizRow) => mapRowsToQuiz(quizRow, byQuiz.get(quizRow.id) ?? []));
  }

  async listPublic(filter: PublicQuizFilter = {}): Promise<Quiz[]> {
    const conditions = [eq(quizzes.isPublic, true)];
    if (filter.quizType) conditions.push(eq(quizzes.quizType, filter.quizType));
    if (filter.genre) conditions.push(eq(quizzes.genre, filter.genre));

    const quizRows = await this.db
      .select()
      .from(quizzes)
      .where(and(...conditions));
    if (quizRows.length === 0) return [];

    quizRows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    const ids = quizRows.map((q) => q.id);
    const questionRows = await this.db
      .select()
      .from(questions)
      .where(inArray(questions.quizId, ids))
      .orderBy(asc(questions.position));

    const byQuiz = new Map<string, Array<typeof questions.$inferSelect>>();
    for (const row of questionRows) {
      const list = byQuiz.get(row.quizId) ?? [];
      list.push(row);
      byQuiz.set(row.quizId, list);
    }

    return quizRows.map((quizRow) => mapRowsToQuiz(quizRow, byQuiz.get(quizRow.id) ?? []));
  }

  async incrementView(id: string): Promise<number | undefined> {
    const rows = await this.db
      .update(quizzes)
      .set({ viewCount: sql`${quizzes.viewCount} + 1` })
      .where(and(eq(quizzes.id, id), eq(quizzes.isPublic, true)))
      .returning({ viewCount: quizzes.viewCount });
    return rows[0]?.viewCount;
  }

  async setLike(
    id: string,
    likerKey: string,
    liked: boolean,
  ): Promise<QuizLikeResponse | undefined> {
    return this.db.transaction(async (tx) => {
      const [quiz] = await tx
        .select({ id: quizzes.id, isPublic: quizzes.isPublic })
        .from(quizzes)
        .where(eq(quizzes.id, id))
        .limit(1);
      if (!quiz || !quiz.isPublic) return undefined;

      if (liked) {
        const inserted = await tx
          .insert(quizLikes)
          .values({ quizId: id, likerKey, createdAt: new Date() })
          .onConflictDoNothing({ target: [quizLikes.quizId, quizLikes.likerKey] })
          .returning({ quizId: quizLikes.quizId });
        if (inserted.length > 0) {
          const [updated] = await tx
            .update(quizzes)
            .set({ likeCount: sql`${quizzes.likeCount} + 1` })
            .where(eq(quizzes.id, id))
            .returning({ likeCount: quizzes.likeCount });
          return { liked: true, likeCount: updated?.likeCount ?? 0 };
        }
      } else {
        const removed = await tx
          .delete(quizLikes)
          .where(and(eq(quizLikes.quizId, id), eq(quizLikes.likerKey, likerKey)))
          .returning({ quizId: quizLikes.quizId });
        if (removed.length > 0) {
          const [updated] = await tx
            .update(quizzes)
            .set({ likeCount: sql`GREATEST(${quizzes.likeCount} - 1, 0)` })
            .where(eq(quizzes.id, id))
            .returning({ likeCount: quizzes.likeCount });
          return { liked: false, likeCount: updated?.likeCount ?? 0 };
        }
      }

      const [current] = await tx
        .select({ likeCount: quizzes.likeCount })
        .from(quizzes)
        .where(eq(quizzes.id, id))
        .limit(1);
      return { liked, likeCount: current?.likeCount ?? 0 };
    });
  }

  async getLikedQuizIds(likerKey: string, quizIds: string[]): Promise<Set<string>> {
    if (quizIds.length === 0) return new Set();
    const rows = await this.db
      .select({ quizId: quizLikes.quizId })
      .from(quizLikes)
      .where(and(eq(quizLikes.likerKey, likerKey), inArray(quizLikes.quizId, quizIds)));
    return new Set(rows.map((row) => row.quizId));
  }

  async update(id: string, ownerKey: string, input: QuizUpdateInput): Promise<Quiz | undefined> {
    return this.db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(quizzes)
        .where(and(eq(quizzes.id, id), eq(quizzes.ownerKey, ownerKey)))
        .limit(1);
      if (!existing) return undefined;

      await tx
        .update(quizzes)
        .set({
          title: input.title ?? existing.title,
          quizType: input.quizType ?? existing.quizType,
          genre: input.genre ?? existing.genre,
          isPublic: input.isPublic ?? existing.isPublic,
        })
        .where(eq(quizzes.id, id));

      if (input.questions) {
        const oldRows = await tx.select().from(questions).where(eq(questions.quizId, id));
        if (oldRows.length > 0) {
          await tx.delete(questions).where(eq(questions.quizId, id));
        }
        const rows = toQuestionRows(id, input.questions);
        if (rows.length > 0) {
          await tx.insert(questions).values(rows);
        }
      }

      const [updatedQuiz] = await tx.select().from(quizzes).where(eq(quizzes.id, id)).limit(1);
      const questionRows = await tx
        .select()
        .from(questions)
        .where(eq(questions.quizId, id))
        .orderBy(asc(questions.position));
      return mapRowsToQuiz(updatedQuiz!, questionRows);
    });
  }

  async delete(id: string, ownerKey: string): Promise<boolean> {
    const deleted = await this.db
      .delete(quizzes)
      .where(and(eq(quizzes.id, id), eq(quizzes.ownerKey, ownerKey)))
      .returning({ id: quizzes.id });
    return deleted.length > 0;
  }

  async duplicate(
    id: string,
    ownerKey: string,
    options: DuplicateQuizOptions = {},
  ): Promise<Quiz | undefined> {
    const existing = await this.get(id);
    if (!existing) return undefined;
    if (existing.ownerKey !== ownerKey && !(options.allowPublic && existing.isPublic)) {
      return undefined;
    }
    return this.create({
      ownerKey,
      title: `${existing.title} (Copy)`.slice(0, 120),
      quizType: existing.quizType,
      genre: existing.genre,
      isPublic: false,
      questions: existing.questions.map((q) => ({
        type: q.type,
        text: q.text,
        imageUrl: q.imageUrl,
        timeLimitS: q.timeLimitS,
        options: q.options,
        correct: q.correct,
      })),
    });
  }

  async claimOwner(fromOwnerKey: string, toOwnerKey: string): Promise<number> {
    if (fromOwnerKey === toOwnerKey) return 0;
    const rows = await this.db
      .update(quizzes)
      .set({ ownerKey: toOwnerKey })
      .where(eq(quizzes.ownerKey, fromOwnerKey))
      .returning({ id: quizzes.id });
    return rows.length;
  }
}
