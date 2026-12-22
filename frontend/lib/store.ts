"use client";

import { create } from "zustand";
import type {
  GameCountdownPayload,
  GameEndedPayload,
  GamePausedPayload,
  GameResumedPayload,
  LeaderboardUpdatePayload,
  LobbyUpdatePayload,
  PlayerSummary,
  PublicQuestion,
  PublicRoomSettings,
  QuestionProgressPayload,
  QuestionResultPayload,
  RoomPhase,
  RoomStateSnapshot,
} from "@quizblast/shared";

export interface RoomStoreState {
  code: string | null;
  role: "host" | "player" | "spectator" | null;
  playerId: string | null;
  quizTitle: string | null;
  phase: RoomPhase | null;
  paused: boolean;
  pauseReason?: "host_paused" | "host_disconnected";
  remainingMsWhenPaused?: number;
  locked: boolean;
  settings: PublicRoomSettings | null;
  players: PlayerSummary[];
  spectatorCount: number;
  countdown?: GameCountdownPayload;
  currentQuestion?: PublicQuestion;
  answeredCount: number;
  totalPlayers: number;
  answeredIds: string[];
  liveDistribution: number[];
  hasAnswered: boolean;
  submittedChoice?: number[];
  lastResult?: QuestionResultPayload;
  leaderboard?: LeaderboardUpdatePayload;
  ended?: GameEndedPayload;
  you?: RoomStateSnapshot["you"];
  connected: boolean;
  kicked: boolean;
  lastError?: { code: string; message: string };

  applySnapshot: (snap: RoomStateSnapshot) => void;
  applyLobbyUpdate: (payload: LobbyUpdatePayload) => void;
  applyCountdown: (payload: GameCountdownPayload) => void;
  applyQuestionShow: (payload: PublicQuestion) => void;
  applyProgress: (payload: QuestionProgressPayload) => void;
  applyQuestionResult: (payload: QuestionResultPayload) => void;
  applyLeaderboard: (payload: LeaderboardUpdatePayload) => void;
  applyPaused: (payload: GamePausedPayload) => void;
  applyResumed: (payload: GameResumedPayload) => void;
  applyPodium: (payload: GameEndedPayload) => void;
  applyEnded: (payload: GameEndedPayload) => void;
  markAnsweredLocally: (choice: number[]) => void;
  clearAnsweredLocally: () => void;
  setConnected: (connected: boolean) => void;
  markKicked: () => void;
  setLastError: (error: { code: string; message: string } | undefined) => void;
  reset: () => void;
}

const INITIAL_STATE = {
  code: null,
  role: null,
  playerId: null,
  quizTitle: null,
  phase: null,
  paused: false,
  pauseReason: undefined,
  remainingMsWhenPaused: undefined,
  locked: false,
  settings: null,
  players: [],
  spectatorCount: 0,
  countdown: undefined,
  currentQuestion: undefined,
  answeredCount: 0,
  totalPlayers: 0,
  answeredIds: [],
  liveDistribution: [],
  hasAnswered: false,
  submittedChoice: undefined,
  lastResult: undefined,
  leaderboard: undefined,
  ended: undefined,
  you: undefined,
  connected: false,
  kicked: false,
  lastError: undefined,
} satisfies Partial<RoomStoreState>;

export const useRoomStore = create<RoomStoreState>((set, get) => ({
  ...INITIAL_STATE,

  applySnapshot: (snap) =>
    set((state) => {
      const previousPlayerId = state.playerId;
      const you = snap.you ? snap.you : snap.role === "player" && state.you ? state.you : undefined;
      return {
        code: snap.code,
        role: snap.role,
        playerId: you?.playerId ?? previousPlayerId,
        quizTitle: snap.quizTitle,
        phase: snap.phase,
        paused: snap.paused,
        pauseReason: snap.pauseReason,
        remainingMsWhenPaused: snap.remainingMsWhenPaused,
        locked: snap.locked,
        settings: snap.settings,
        players: snap.players,
        spectatorCount: snap.spectatorCount,
        countdown: snap.countdown,
        currentQuestion: snap.currentQuestion,
        answeredCount: snap.answeredCount,
        totalPlayers: snap.totalPlayers,
        answeredIds: snap.answeredIds ?? [],
        liveDistribution: snap.liveDistribution ?? [],
        hasAnswered: snap.hasAnswered ?? (snap.role === "player" ? false : false),
        submittedChoice: snap.submittedChoice,
        lastResult: snap.lastResult,
        leaderboard: snap.leaderboard,
        ended: snap.ended,
        you,
        connected: true,
        kicked: false,
      };
    }),

  applyLobbyUpdate: (payload) =>
    set((state) => {
      const me = state.playerId ? payload.players.find((p) => p.id === state.playerId) : undefined;
      return {
        players: payload.players,
        totalPlayers: payload.totalPlayers ?? payload.players.length,
        spectatorCount: payload.spectatorCount,
        locked: payload.locked,
        settings: payload.settings,
        you:
          state.you && me
            ? {
                ...state.you,
                score: me.score,
                streak: me.streak,
                rank: me.rank,
                previousRank: me.previousRank,
              }
            : state.you,
      };
    }),

  applyCountdown: (payload) =>
    set({
      phase: "COUNTDOWN",
      paused: false,
      pauseReason: undefined,
      remainingMsWhenPaused: undefined,
      countdown: payload,
      currentQuestion: undefined,
      lastResult: undefined,
      leaderboard: undefined,
      answeredCount: 0,
      answeredIds: [],
      liveDistribution: [],
      hasAnswered: false,
      submittedChoice: undefined,
    }),

  applyQuestionShow: (payload) =>
    set((state) => ({
      phase: "QUESTION_ACTIVE",
      paused: false,
      pauseReason: undefined,
      remainingMsWhenPaused: undefined,
      currentQuestion: payload,
      countdown: undefined,
      lastResult: undefined,
      answeredCount: 0,
      totalPlayers: state.totalPlayers || state.players.length,
      answeredIds: [],
      liveDistribution: [],
      hasAnswered: false,
      submittedChoice: undefined,
    })),

  applyProgress: (payload) =>
    set((state) => {
      const merged = new Set(state.answeredIds);
      for (const id of payload.answeredIds ?? []) merged.add(id);
      for (const id of payload.newlyAnsweredIds ?? []) merged.add(id);
      return {
        answeredCount: payload.answeredCount,
        totalPlayers: payload.totalPlayers,
        answeredIds: Array.from(merged),
        liveDistribution: payload.liveDistribution ?? state.liveDistribution,
      };
    }),

  applyQuestionResult: (payload) =>
    set((state) => {
      const players = payload.perPlayer
        ? state.players.map((player) => {
            const row = payload.perPlayer?.find((r) => r.playerId === player.id);
            if (!row) return player;
            return { ...player, score: row.totalScore, streak: row.streak };
          })
        : state.players;

      const you =
        payload.you && state.you
          ? {
              ...state.you,
              score: payload.you.totalScore,
              streak: payload.you.streak,
            }
          : state.you;

      return {
        phase: "QUESTION_RESULT",
        paused: false,
        lastResult: payload,
        players,
        you,
      };
    }),

  applyLeaderboard: (payload) =>
    set((state) => ({
      phase: state.phase === "LOBBY" ? "LOBBY" : "LEADERBOARD",
      leaderboard: payload,
      players: payload.top,
      you:
        payload.you && state.you
          ? {
              ...state.you,
              score: payload.you.score,
              rank: payload.you.rank,
              previousRank: payload.you.previousRank ?? state.you.previousRank,
              streak: payload.you.streak ?? state.you.streak,
            }
          : state.you,
    })),

  applyPaused: (payload) =>
    set({
      paused: true,
      pauseReason: payload.reason,
      remainingMsWhenPaused: payload.remainingMs,
    }),

  applyResumed: (payload) =>
    set((state) => ({
      paused: false,
      pauseReason: undefined,
      remainingMsWhenPaused: undefined,
      countdown:
        state.phase === "COUNTDOWN" && state.countdown
          ? { ...state.countdown, endsAt: payload.endsAt }
          : state.countdown,
      currentQuestion:
        state.phase === "QUESTION_ACTIVE" && state.currentQuestion
          ? { ...state.currentQuestion, endsAt: payload.endsAt }
          : state.currentQuestion,
    })),

  applyPodium: (payload) =>
    set({
      phase: "PODIUM",
      paused: false,
      pauseReason: undefined,
      remainingMsWhenPaused: undefined,
      ended: payload,
    }),

  applyEnded: (payload) =>
    set({
      phase: "ENDED",
      paused: false,
      pauseReason: undefined,
      remainingMsWhenPaused: undefined,
      ended: payload,
    }),

  markAnsweredLocally: (choice) =>
    set({
      hasAnswered: true,
      submittedChoice: choice,
    }),

  clearAnsweredLocally: () =>
    set({
      hasAnswered: false,
      submittedChoice: undefined,
    }),

  setConnected: (connected) => set({ connected }),

  markKicked: () => set({ kicked: true }),

  setLastError: (error) => set({ lastError: error }),

  reset: () => {
    const currentActions = get();
    set({
      ...INITIAL_STATE,
      applySnapshot: currentActions.applySnapshot,
      applyLobbyUpdate: currentActions.applyLobbyUpdate,
      applyCountdown: currentActions.applyCountdown,
      applyQuestionShow: currentActions.applyQuestionShow,
      applyProgress: currentActions.applyProgress,
      applyQuestionResult: currentActions.applyQuestionResult,
      applyLeaderboard: currentActions.applyLeaderboard,
      applyPaused: currentActions.applyPaused,
      applyResumed: currentActions.applyResumed,
      applyPodium: currentActions.applyPodium,
      applyEnded: currentActions.applyEnded,
      markAnsweredLocally: currentActions.markAnsweredLocally,
      clearAnsweredLocally: currentActions.clearAnsweredLocally,
      setConnected: currentActions.setConnected,
      markKicked: currentActions.markKicked,
      setLastError: currentActions.setLastError,
      reset: currentActions.reset,
    });
  },
}));
