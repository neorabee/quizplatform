import type {
  PublicQuizFilter,
  Quiz,
  QuizCreateInput,
  QuizLikeResponse,
  QuizUpdateInput,
} from "@quizblast/shared";

export interface DuplicateQuizOptions {
  /** Allow copying a quiz that is marked public even if the caller does not own it. */
  allowPublic?: boolean;
}

export interface QuizStore {
  create(input: QuizCreateInput): Promise<Quiz>;
  get(id: string): Promise<Quiz | undefined>;
  getForOwner(id: string, ownerKey: string): Promise<Quiz | undefined>;
  listByOwner(ownerKey: string): Promise<Quiz[]>;
  listPublic(filter?: PublicQuizFilter): Promise<Quiz[]>;
  incrementView(id: string): Promise<number | undefined>;
  setLike(id: string, likerKey: string, liked: boolean): Promise<QuizLikeResponse | undefined>;
  getLikedQuizIds(likerKey: string, quizIds: string[]): Promise<Set<string>>;
  update(id: string, ownerKey: string, input: QuizUpdateInput): Promise<Quiz | undefined>;
  delete(id: string, ownerKey: string): Promise<boolean>;
  duplicate(
    id: string,
    ownerKey: string,
    options?: DuplicateQuizOptions,
  ): Promise<Quiz | undefined>;
  /** Reassign every quiz owned by `fromOwnerKey` to `toOwnerKey` (used when a guest signs in). */
  claimOwner(fromOwnerKey: string, toOwnerKey: string): Promise<number>;
}
