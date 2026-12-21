import { randomUUID } from "node:crypto";
import type {
  Quiz,
  QuizCreateInput,
  QuizQuestion,
  QuizQuestionInput,
  QuizUpdateInput,
} from "@quizblast/shared";
import type { QuizStore } from "./QuizStore.js";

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

  async create(input: QuizCreateInput): Promise<Quiz> {
    const id = `quiz_${randomUUID()}`;
    const quiz: Quiz = {
      id,
      ownerKey: input.ownerKey,
      title: input.title,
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

  async update(id: string, ownerKey: string, input: QuizUpdateInput): Promise<Quiz | undefined> {
    const existing = this.quizzes.get(id);
    if (!existing || existing.ownerKey !== ownerKey) return undefined;

    const updated: Quiz = {
      ...existing,
      title: input.title ?? existing.title,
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
    return this.quizzes.delete(id);
  }

  async duplicate(id: string, ownerKey: string): Promise<Quiz | undefined> {
    const existing = this.quizzes.get(id);
    if (!existing || existing.ownerKey !== ownerKey) return undefined;

    const newId = `quiz_${randomUUID()}`;
    const copy: Quiz = {
      ...structuredClone(existing),
      id: newId,
      title: `${existing.title} (Copy)`.slice(0, 120),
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
