import {
  HistoryGameAnalyticsSchema,
  HistoryGameListResponseSchema,
  PlayerHistoryResponseSchema,
  PublicRoomListResponseSchema,
  RoomCheckResultSchema,
  QuizSchema,
  type HistoryGameAnalytics,
  type HistoryGameSummary,
  type PlayerHistoryResponse,
  type PublicRoomListing,
  type Quiz,
  type QuizCreateInput,
  type QuizQuestionInput,
  type QuizUpdateInput,
  type RoomCheckResult,
} from "@quizblast/shared";
import { z } from "zod";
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
  let res: Response;
  try {
    res = await fetch(`${getServerUrl()}${path}`, {
      ...init,
      headers: {
        "content-type": "application/json",
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    throw new ApiError(
      "network_error",
      "Couldn't reach the quiz server. Is it running on port 4000?",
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
      errObj.code ?? "request_failed",
      errObj.message ?? `Request failed with status ${res.status}`,
      res.status,
    );
  }

  return json as T;
}

const QuizListResponseSchema = z.object({
  quizzes: z.array(QuizSchema),
});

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
      "Couldn't reach the upload server. Is it running on port 4000?",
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

export async function getPlayerHistory(playerId: string): Promise<PlayerHistoryResponse | null> {
  try {
    const data = await apiFetch<unknown>(`/history/player/${encodeURIComponent(playerId)}`, {
      method: "GET",
      cache: "no-store",
    });
    return PlayerHistoryResponseSchema.parse(data);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return null;
    }
    throw err;
  }
}

export type { QuizQuestionInput };
