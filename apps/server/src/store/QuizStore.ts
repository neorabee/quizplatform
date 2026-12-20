import type { Quiz, QuizCreateInput, QuizUpdateInput } from "@quizblast/shared";

export interface QuizStore {
  create(input: QuizCreateInput): Promise<Quiz>;
  get(id: string): Promise<Quiz | undefined>;
  getForOwner(id: string, ownerKey: string): Promise<Quiz | undefined>;
  listByOwner(ownerKey: string): Promise<Quiz[]>;
  update(id: string, ownerKey: string, input: QuizUpdateInput): Promise<Quiz | undefined>;
  delete(id: string, ownerKey: string): Promise<boolean>;
  duplicate(id: string, ownerKey: string): Promise<Quiz | undefined>;
}
