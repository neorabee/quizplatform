"use client";

import type { Socket } from "socket.io-client";
import {
  ErrorPayloadSchema,
  GameCountdownPayloadSchema,
  GameEndedPayloadSchema,
  GamePausedPayloadSchema,
  GamePodiumPayloadSchema,
  GameResumedPayloadSchema,
  LeaderboardUpdatePayloadSchema,
  LobbyUpdatePayloadSchema,
  PlayerKickedPayloadSchema,
  QuestionProgressPayloadSchema,
  QuestionResultPayloadSchema,
  QuestionShowPayloadSchema,
  RoomStateSnapshotSchema,
  SOCKET_EVENTS,
} from "@quizblast/shared";
import { useRoomStore } from "./store";

let wiredSocket: Socket | null = null;

/**
 * Attach global Socket.IO -> Zustand store event wiring exactly once per socket.
 * Payloads are validated with the shared Zod schemas before touching the store.
 */
export function wireRoomEvents(socket: Socket): void {
  if (wiredSocket === socket) return;
  wiredSocket = socket;

  const store = () => useRoomStore.getState();

  socket.on("connect", () => {
    store().setConnected(true);
  });

  socket.on("disconnect", () => {
    store().setConnected(false);
  });

  socket.on(SOCKET_EVENTS.ROOM_STATE, (raw: unknown) => {
    const parsed = RoomStateSnapshotSchema.safeParse(raw);
    if (parsed.success) {
      store().applySnapshot(parsed.data);
    }
  });

  socket.on(SOCKET_EVENTS.LOBBY_UPDATE, (raw: unknown) => {
    const parsed = LobbyUpdatePayloadSchema.safeParse(raw);
    if (parsed.success) {
      store().applyLobbyUpdate(parsed.data);
    }
  });

  socket.on(SOCKET_EVENTS.GAME_COUNTDOWN, (raw: unknown) => {
    const parsed = GameCountdownPayloadSchema.safeParse(raw);
    if (parsed.success) {
      store().applyCountdown(parsed.data);
    }
  });

  socket.on(SOCKET_EVENTS.QUESTION_SHOW, (raw: unknown) => {
    const parsed = QuestionShowPayloadSchema.safeParse(raw);
    if (parsed.success) {
      store().applyQuestionShow(parsed.data);
    }
  });

  socket.on(SOCKET_EVENTS.QUESTION_PROGRESS, (raw: unknown) => {
    const parsed = QuestionProgressPayloadSchema.safeParse(raw);
    if (parsed.success) {
      store().applyProgress(parsed.data);
    }
  });

  socket.on(SOCKET_EVENTS.QUESTION_RESULT, (raw: unknown) => {
    const parsed = QuestionResultPayloadSchema.safeParse(raw);
    if (parsed.success) {
      store().applyQuestionResult(parsed.data);
    }
  });

  socket.on(SOCKET_EVENTS.LEADERBOARD_UPDATE, (raw: unknown) => {
    const parsed = LeaderboardUpdatePayloadSchema.safeParse(raw);
    if (parsed.success) {
      store().applyLeaderboard(parsed.data);
    }
  });

  socket.on(SOCKET_EVENTS.GAME_PAUSED, (raw: unknown) => {
    const parsed = GamePausedPayloadSchema.safeParse(raw);
    if (parsed.success) {
      store().applyPaused(parsed.data);
    }
  });

  socket.on(SOCKET_EVENTS.GAME_RESUMED, (raw: unknown) => {
    const parsed = GameResumedPayloadSchema.safeParse(raw);
    if (parsed.success) {
      store().applyResumed(parsed.data);
    }
  });

  socket.on(SOCKET_EVENTS.GAME_PODIUM, (raw: unknown) => {
    const parsed = GamePodiumPayloadSchema.safeParse(raw);
    if (parsed.success) {
      store().applyPodium(parsed.data);
    }
  });

  socket.on(SOCKET_EVENTS.GAME_ENDED, (raw: unknown) => {
    const parsed = GameEndedPayloadSchema.safeParse(raw);
    if (parsed.success) {
      store().applyEnded(parsed.data);
    }
  });

  socket.on(SOCKET_EVENTS.PLAYER_KICKED, (raw: unknown) => {
    const parsed = PlayerKickedPayloadSchema.safeParse(raw);
    if (parsed.success) {
      store().markKicked();
    }
  });

  socket.on(SOCKET_EVENTS.ERROR, (raw: unknown) => {
    const parsed = ErrorPayloadSchema.safeParse(raw);
    if (parsed.success) {
      store().setLastError(parsed.data);
    }
  });
}

export function resetRoomEventWiringForTests(): void {
  wiredSocket = null;
}
