import {
  AdminUsersResponseSchema,
  HistoryGameAnalyticsSchema,
  HistoryGameListResponseSchema,
  LoginResponseSchema,
  LogoutResponseSchema,
  MeResponseSchema,
  PlayerHistoryResponseSchema,
  PublicQuizDetailSchema,
  PublicQuizListResponseSchema,
  PublicRoomListResponseSchema,
  RoomCheckResultSchema,
  QuizLikeResponseSchema,
  QuizSchema,
  QuizViewResponseSchema,
  type AuthUser,
  type HistoryGameAnalytics,
  type HistoryGameSummary,
  type PlayerHistoryResponse,
  type PublicQuizDetail,
  type PublicQuizFilter,
  type PublicQuizListing,
  type PublicRoomListing,
  type Quiz,
  type QuizCreateInput,
  type QuizQuestionInput,
  type QuizUpdateInput,
  type RoomCheckResult,
} from "@quizblast/shared";
import { z } from "zod";
import { clearStoredAuth, getAuthToken } from "./auth";
import { getServerUrl } from "./config";

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
  }
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body !== undefined && init.body !== null && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  const token = getAuthToken();
  if (token) {
    headers.set("authorization", `Bearer ${token}`);
  }

  let res: Response;
  try {
    res = await fetch(`${getServerUrl()}${path}`, {
      ...init,
      headers,
    });
  } catch {
    throw new ApiError(
      "network_error",
      "Couldn't reach the quiz server. Check your connection and try again.",
      0,
    );
  }

  const text = await res.text();
  let json: unknown = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  }

  if (!res.ok) {
    if (res.status === 401 && path !== "/auth/login" && getAuthToken()) {
      clearStoredAuth();
    }
    const errObj =
      json && typeof json === "object" ? (json as { code?: string; message?: string }) : {};
    throw new ApiError(
      errObj.code ?? "request_failed",
      errObj.message ?? "Something went wrong. Try again?",
      res.status,
    );
  }

  return json as T;
}

const QuizListResponseSchema = z.object({
  quizzes: z.array(QuizSchema),
});

export async function login(
  username: string,
  password: string,
  guestOwnerKey?: string,
): Promise<{ token: string; user: AuthUser }> {
  const data = await apiFetch<unknown>("/auth/login", {
    method: "POST",
    body: JSON.stringify({
      username,
      password,
      ...(guestOwnerKey ? { guestOwnerKey } : {}),
    }),
  });
  return LoginResponseSchema.parse(data);
}

export async function getMe(): Promise<AuthUser> {
  const data = await apiFetch<unknown>("/auth/me", {
    method: "GET",
    cache: "no-store",
  });
  return MeResponseSchema.parse(data).user;
}

export async function logout(): Promise<void> {
  const data = await apiFetch<unknown>("/auth/logout", {
    method: "POST",
    body: "{}",
  });
  LogoutResponseSchema.parse(data);
}

export async function listQuizzes(ownerKey: string): Promise<Quiz[]> {
  const data = await apiFetch<unknown>(`/quizzes?ownerKey=${encodeURIComponent(ownerKey)}`, {
    method: "GET",
    cache: "no-store",
  });
  return QuizListResponseSchema.parse(data).quizzes;
}

export async function getQuiz(id: string, ownerKey: string): Promise<Quiz> {
  const data = await apiFetch<unknown>(
    `/quizzes/${encodeURIComponent(id)}?ownerKey=${encodeURIComponent(ownerKey)}`,
    { method: "GET", cache: "no-store" },
  );
  return QuizSchema.parse(data);
}

export async function createQuiz(input: QuizCreateInput): Promise<Quiz> {
  const data = await apiFetch<unknown>("/quizzes", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return QuizSchema.parse(data);
}

export async function updateQuiz(
  id: string,
  ownerKey: string,
  input: QuizUpdateInput,
): Promise<Quiz> {
  const data = await apiFetch<unknown>(`/quizzes/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify({ ...input, ownerKey }),
  });
  return QuizSchema.parse(data);
}

export async function deleteQuiz(id: string, ownerKey: string): Promise<void> {
  await apiFetch<{ deleted: boolean }>(
    `/quizzes/${encodeURIComponent(id)}?ownerKey=${encodeURIComponent(ownerKey)}`,
    { method: "DELETE" },
  );
}

export async function duplicateQuiz(id: string, ownerKey: string): Promise<Quiz> {
  const data = await apiFetch<unknown>(`/quizzes/${encodeURIComponent(id)}/duplicate`, {
    method: "POST",
    body: JSON.stringify({ ownerKey }),
  });
  return QuizSchema.parse(data);
}

export async function listPublicQuizzes(
  filter: PublicQuizFilter = {},
  ownerKey?: string,
): Promise<PublicQuizListing[]> {
  const params = new URLSearchParams();
  if (filter.quizType) params.set("quizType", filter.quizType);
  if (filter.genre) params.set("genre", filter.genre);
  if (ownerKey) params.set("ownerKey", ownerKey);
  const query = params.toString();
  const data = await apiFetch<unknown>(`/quizzes/public${query ? `?${query}` : ""}`, {
    method: "GET",
    cache: "no-store",
  });
  const parsed = PublicQuizListResponseSchema.safeParse(data);
  if (!parsed.success) {
    throw new ApiError(
      "invalid_response",
      "The public quiz catalog response was incomplete. Refresh and try again.",
      502,
    );
  }
  return parsed.data.quizzes;
}

function isMissingRouteError(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.status === 404 &&
    /^Route GET:.* not found/i.test(error.message)
  );
}

/**
 * Older backends predate GET /quizzes/public/:id. They can still copy a public
 * quiz, so duplicate into a throwaway owner, strip answers, then remove the copy.
 */
async function getLegacyPublicQuizDetail(
  id: string,
  ownerKey: string | undefined,
): Promise<PublicQuizDetail> {
  const tempOwnerKey = ownerKey ?? `owner_preview_${Math.random().toString(36).slice(2, 12)}`;
  let copy: Quiz | null = null;
  try {
    copy = await duplicateQuiz(id, tempOwnerKey);
    const questions = copy.questions.map((question) => ({
      id: question.id,
      position: question.position,
      type: question.type,
      text: question.text,
      imageUrl: question.imageUrl ?? null,
      timeLimitS: question.timeLimitS,
      options: [...question.options],
    }));
    return PublicQuizDetailSchema.parse({
      id,
      title: copy.title.replace(/ \(Copy\)$/, ""),
      quizType: copy.quizType,
      genre: copy.genre,
      questionCount: questions.length,
      previewQuestion: questions[0]?.text ?? "",
      viewCount: 0,
      likeCount: 0,
      liked: false,
      createdAt: copy.createdAt,
      questions,
    });
  } catch {
    throw new ApiError(
      "preview_unavailable",
      "This server version doesn't provide full quiz previews yet. You can still host or copy the quiz.",
      502,
    );
  } finally {
    if (copy) {
      await deleteQuiz(copy.id, copy.ownerKey).catch(() => undefined);
    }
  }
}

export async function getPublicQuiz(id: string, ownerKey?: string): Promise<PublicQuizDetail> {
  const query = ownerKey ? `?ownerKey=${encodeURIComponent(ownerKey)}` : "";
  let data: unknown;
  try {
    data = await apiFetch<unknown>(`/quizzes/public/${encodeURIComponent(id)}${query}`, {
      method: "GET",
      cache: "no-store",
    });
  } catch (error) {
    if (isMissingRouteError(error)) {
      return getLegacyPublicQuizDetail(id, ownerKey);
    }
    throw error;
  }
  const parsed = PublicQuizDetailSchema.safeParse(data);
  if (!parsed.success) {
    throw new ApiError(
      "invalid_response",
      "That quiz preview response was incomplete. Refresh and try again.",
      502,
    );
  }
  return parsed.data;
}

export async function recordQuizView(id: string): Promise<number> {
  const data = await apiFetch<unknown>(`/quizzes/${encodeURIComponent(id)}/view`, {
    method: "POST",
  });
  return QuizViewResponseSchema.parse(data).viewCount;
}

export async function setQuizLike(
  id: string,
  ownerKey: string,
  liked: boolean,
): Promise<{ liked: boolean; likeCount: number }> {
  const data = await apiFetch<unknown>(`/quizzes/${encodeURIComponent(id)}/like`, {
    method: "PUT",
    body: JSON.stringify({ liked, ownerKey }),
  });
  return QuizLikeResponseSchema.parse(data);
}

export async function checkRoomCode(code: string): Promise<RoomCheckResult> {
  const data = await apiFetch<unknown>(`/rooms/${encodeURIComponent(code)}/check`, {
    method: "GET",
    cache: "no-store",
  });
  return RoomCheckResultSchema.parse(data);
}

const UploadResponseSchema = z.object({
  url: z.string().min(1),
});

export async function uploadImage(file: File): Promise<string> {
  const form = new FormData();
  form.append("file", file, file.name || "question-image");

  let res: Response;
  try {
    res = await fetch(`${getServerUrl()}/uploads`, {
      method: "POST",
      body: form,
    });
  } catch {
    throw new ApiError(
      "network_error",
      "Couldn't reach the upload server. Check your connection and try again.",
      0,
    );
  }

  const text = await res.text();
  let json: unknown = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  }

  if (!res.ok) {
    const errObj =
      json && typeof json === "object" ? (json as { code?: string; message?: string }) : {};
    throw new ApiError(
      errObj.code ?? "upload_failed",
      errObj.message ?? "Couldn't upload that image.",
      res.status,
    );
  }

  return UploadResponseSchema.parse(json).url;
}

export async function listAdminUsers(): Promise<AuthUser[]> {
  const data = await apiFetch<unknown>("/admin/users", {
    method: "GET",
    cache: "no-store",
  });
  return AdminUsersResponseSchema.parse(data).users;
}

export async function listAdminPublicQuizzes(): Promise<PublicQuizListing[]> {
  const data = await apiFetch<unknown>("/admin/quizzes", {
    method: "GET",
    cache: "no-store",
  });
  return PublicQuizListResponseSchema.parse(data).quizzes;
}

export async function adminGetPublicQuiz(id: string): Promise<Quiz> {
  const data = await apiFetch<unknown>(`/admin/quizzes/${encodeURIComponent(id)}`, {
    method: "GET",
    cache: "no-store",
  });
  return QuizSchema.parse(data);
}

export async function adminUpdatePublicQuiz(id: string, input: QuizUpdateInput): Promise<Quiz> {
  const data = await apiFetch<unknown>(`/admin/quizzes/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(input),
  });
  return QuizSchema.parse(data);
}

export async function adminDeletePublicQuiz(id: string): Promise<void> {
  await apiFetch<unknown>(`/admin/quizzes/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export async function listPublicRooms(): Promise<PublicRoomListing[]> {
  const data = await apiFetch<unknown>("/rooms/public", {
    method: "GET",
    cache: "no-store",
  });
  return PublicRoomListResponseSchema.parse(data).rooms;
}

export async function getHistoryGames(ownerKey: string): Promise<HistoryGameSummary[]> {
  const data = await apiFetch<unknown>(`/history?ownerKey=${encodeURIComponent(ownerKey)}`, {
    method: "GET",
    cache: "no-store",
  });
  return HistoryGameListResponseSchema.parse(data).games;
}

export async function getHistoryGame(
  gameId: string,
  ownerKey: string,
): Promise<HistoryGameAnalytics> {
  const data = await apiFetch<unknown>(
    `/history/${encodeURIComponent(gameId)}?ownerKey=${encodeURIComponent(ownerKey)}`,
    { method: "GET", cache: "no-store" },
  );
  return HistoryGameAnalyticsSchema.parse(data);
}

export async function getPlayerHistory(
  playerId: string,
  playerToken?: string,
): Promise<PlayerHistoryResponse | null> {
  try {
    const data = await apiFetch<unknown>(`/history/player/${encodeURIComponent(playerId)}`, {
      method: "GET",
      cache: "no-store",
      ...(playerToken ? { headers: { "x-player-token": playerToken } } : {}),
    });
    return PlayerHistoryResponseSchema.parse(data);
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 401)) {
      return null;
    }
    throw err;
  }
}

export type { QuizQuestionInput };
