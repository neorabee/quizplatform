import { randomUUID } from "node:crypto";
import type {
  PublicQuizFilter,
  Quiz,
  QuizCreateInput,
  QuizLikeResponse,
  QuizQuestion,
  QuizQuestionInput,
  QuizUpdateInput,
} from "@quizblast/shared";
import type { DuplicateQuizOptions, QuizStore } from "./QuizStore.js";

function normalizeQuestions(inputs: QuizQuestionInput[]): QuizQuestion[] {
  return inputs.map((q, idx) => ({
    id: q.id ?? `q_${randomUUID().slice(0, 8)}`,
    position: idx,
    type: q.type,
    text: q.text,
    imageUrl: q.imageUrl ?? null,
    timeLimitS: q.timeLimitS,
    options: [...q.options],
    correct: Array.from(new Set(q.correct)).sort((a, b) => a - b),
  }));
}

export class MemoryQuizStore implements QuizStore {
  private quizzes = new Map<string, Quiz>();
  private likes = new Map<string, Set<string>>();

  async create(input: QuizCreateInput): Promise<Quiz> {
    const id = `quiz_${randomUUID()}`;
    const quiz: Quiz = {
      id,
      ownerKey: input.ownerKey,
      title: input.title,
      quizType: input.quizType,
      genre: input.genre,
      isPublic: input.isPublic,
      viewCount: 0,
      likeCount: 0,
      createdAt: new Date().toISOString(),
      questions: normalizeQuestions(input.questions),
    };
    this.quizzes.set(id, quiz);
    return structuredClone(quiz);
  }

  async get(id: string): Promise<Quiz | undefined> {
    const quiz = this.quizzes.get(id);
    return quiz ? structuredClone(quiz) : undefined;
  }

  async getForOwner(id: string, ownerKey: string): Promise<Quiz | undefined> {
    const quiz = this.quizzes.get(id);
    if (!quiz || quiz.ownerKey !== ownerKey) return undefined;
    return structuredClone(quiz);
  }

  async listByOwner(ownerKey: string): Promise<Quiz[]> {
    return Array.from(this.quizzes.values())
      .filter((q) => q.ownerKey === ownerKey)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((q) => structuredClone(q));
  }

  async listPublic(filter: PublicQuizFilter = {}): Promise<Quiz[]> {
    return Array.from(this.quizzes.values())
      .filter(
        (q) =>
          q.isPublic &&
          (!filter.quizType || q.quizType === filter.quizType) &&
          (!filter.genre || q.genre === filter.genre),
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((q) => structuredClone(q));
  }

  async incrementView(id: string): Promise<number | undefined> {
    const existing = this.quizzes.get(id);
    if (!existing || !existing.isPublic) return undefined;
    const viewCount = existing.viewCount + 1;
    this.quizzes.set(id, { ...existing, viewCount });
    return viewCount;
  }

  async setLike(
    id: string,
    likerKey: string,
    liked: boolean,
  ): Promise<QuizLikeResponse | undefined> {
    const existing = this.quizzes.get(id);
    if (!existing || !existing.isPublic) return undefined;

    const set = this.likes.get(id) ?? new Set<string>();
    let changed = false;
    if (liked) {
      if (!set.has(likerKey)) {
        set.add(likerKey);
        changed = true;
      }
    } else if (set.delete(likerKey)) {
      changed = true;
    }
    this.likes.set(id, set);

    const likeCount = changed
      ? Math.max(0, existing.likeCount + (liked ? 1 : -1))
      : existing.likeCount;
    if (changed) {
      this.quizzes.set(id, { ...existing, likeCount });
    }
    return { liked, likeCount };
  }

  async getLikedQuizIds(likerKey: string, quizIds: string[]): Promise<Set<string>> {
    const result = new Set<string>();
    for (const id of quizIds) {
      if (this.likes.get(id)?.has(likerKey)) result.add(id);
    }
    return result;
  }

  async update(id: string, ownerKey: string, input: QuizUpdateInput): Promise<Quiz | undefined> {
    const existing = this.quizzes.get(id);
    if (!existing || existing.ownerKey !== ownerKey) return undefined;

    const updated: Quiz = {
      ...existing,
      title: input.title ?? existing.title,
      quizType: input.quizType ?? existing.quizType,
      genre: input.genre ?? existing.genre,
      isPublic: input.isPublic ?? existing.isPublic,
      questions: input.questions
        ? normalizeQuestions(input.questions)
        : existing.questions.map((q) => ({ ...q })),
    };
    this.quizzes.set(id, updated);
    return structuredClone(updated);
  }

  async delete(id: string, ownerKey: string): Promise<boolean> {
    const existing = this.quizzes.get(id);
    if (!existing || existing.ownerKey !== ownerKey) return false;
    this.likes.delete(id);
    return this.quizzes.delete(id);
  }

  async duplicate(
    id: string,
    ownerKey: string,
    options: DuplicateQuizOptions = {},
  ): Promise<Quiz | undefined> {
    const existing = this.quizzes.get(id);
    const canCopy =
      existing &&
      (existing.ownerKey === ownerKey || (Boolean(options.allowPublic) && existing.isPublic));
    if (!existing || !canCopy) return undefined;

    const newId = `quiz_${randomUUID()}`;
    const copy: Quiz = {
      ...structuredClone(existing),
      id: newId,
      ownerKey,
      title: `${existing.title} (Copy)`.slice(0, 120),
      isPublic: false,
      viewCount: 0,
      likeCount: 0,
      createdAt: new Date().toISOString(),
      questions: existing.questions.map((q) => ({
        ...q,
        id: `q_${randomUUID().slice(0, 8)}`,
      })),
    };
    this.quizzes.set(newId, copy);
    return structuredClone(copy);
  }

  async claimOwner(fromOwnerKey: string, toOwnerKey: string): Promise<number> {
    if (fromOwnerKey === toOwnerKey) return 0;
    let moved = 0;
    for (const [id, quiz] of this.quizzes) {
      if (quiz.ownerKey !== fromOwnerKey) continue;
      this.quizzes.set(id, { ...quiz, ownerKey: toOwnerKey });
      moved += 1;
    }
    return moved;
  }
}
