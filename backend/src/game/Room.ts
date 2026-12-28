import { createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import {
  ANSWER_GRACE_MS,
  resolveUniquePlayerName,
  sanitizePlayerName,
  type AnswerAckPayload,
  type AnswerSubmitPayload,
  type GameCountdownPayload,
  type GameEndedPayload,
  type GamePausedPayload,
  type GameResumedPayload,
  type LobbyUpdatePayload,
  type LeaderboardUpdatePayload,
  type PerPlayerQuestionResult,
  type PodiumEntry,
  type PublicQuestion,
  type PublicRoomSettings,
  type QuestionProgressPayload,
  type QuestionResultPayload,
  type Quiz,
  type RoomPhase,
  type RoomSettings,
  type RoomStateSnapshot,
} from "@quizblast/shared";
import { canTransitionPhase, isPausablePhase } from "./stateMachine.js";
import { evaluateQuestionSubmission } from "./scoring.js";
import type { ClockAndTimers } from "./timers.js";
import type { SaveGameInput } from "../history/analytics.js";

export interface RoomParticipant {
  id: string;
  role: "player" | "spectator";
  name: string;
  avatarSeed: string;
  reconnectToken: string;
  socketId: string | null;
  connected: boolean;
  joinedAt: number;
  score: number;
  streak: number;
  correctCount: number;
  answeredCount: number;
  totalResponseMs: number;
  rank: number;
  previousRank?: number;
  joinedLate: boolean;
}

export interface StoredAnswer {
  playerId: string;
  questionIndex: number;
  choice: number[];
  receivedAt: number;
  responseMs: number;
  accepted: boolean;
  correct: boolean;
  points: number;
  streak: number;
}

export interface SerializedRoomState {
  code: string;
  quiz: Quiz;
  hostToken: string;
  passwordHash?: string;
  createdAt: number;
  lastActivityAt: number;
  endedAt: number | null;
  gameStartedAt: number | null;
  phase: RoomPhase;
  locked: boolean;
  hostConnected: boolean;
  paused: boolean;
  pauseReason?: "host_paused" | "host_disconnected";
  pausedAt?: number | null;
  remainingMsWhenPaused?: number;
  hostDisconnectedAt?: number | null;
  autoAdvanceAt?: number | null;
  currentQuestionIndex: number;
  countdownStartedAt: number | null;
  countdownEndsAt: number | null;
  questionStartedAt: number | null;
  questionEndsAt: number | null;
  settings: Omit<RoomSettings, "password">;
  participants: RoomParticipant[];
  answers: Array<{ questionIndex: number; records: StoredAnswer[] }>;
  lastResult?: QuestionResultPayload;
  lastPerPlayerResults: Array<{ playerId: string; result: PerPlayerQuestionResult }>;
}

export interface RoomEventMap {
  "lobby:update": LobbyUpdatePayload;
  "game:countdown": GameCountdownPayload;
  "question:show": PublicQuestion;
  "question:progress": QuestionProgressPayload;
  "question:result": {
    host: QuestionResultPayload;
    perPlayer: Map<string, PerPlayerQuestionResult>;
  };
  "leaderboard:update": LeaderboardUpdatePayload;
  "game:paused": GamePausedPayload;
  "game:resumed": GameResumedPayload;
  "game:podium": GameEndedPayload;
  "game:ended": GameEndedPayload;
  "player:kicked": { playerId: string; socketId?: string | null };
  "room:ended_disposed": { reason: string };
}

export type RoomEvent = {
  [K in keyof RoomEventMap]: { type: K; payload: RoomEventMap[K] };
}[keyof RoomEventMap];

export type RoomEventListener = (event: RoomEvent) => void;

export interface RoomInitOptions {
  code: string;
  quiz: Quiz;
  hostToken: string;
  timers: ClockAndTimers;
  onEvent?: RoomEventListener;
  settings?: Partial<Omit<RoomSettings, "password">>;
  createdAt?: number;
  /** Precomputed password hash; plaintext password must never be stored on Room */
  passwordHash?: string;
}

export interface RoomCreateParticipantInput {
  name: string;
  avatarSeed: string;
  role?: "player" | "spectator";
  socketId?: string | null;
}

export interface RoomCreateParticipantResult {
  ok: true;
  participant: RoomParticipant;
  reconnectToken: string;
}

export interface RoomJoinError {
  ok: false;
  code: "room_locked" | "room_ended";
  message: string;
}

export interface RoomJoinSuccess {
  ok: true;
  participant: RoomParticipant;
  reconnectToken: string;
}

export type RoomJoinResult = RoomJoinSuccess | RoomJoinError;

const COUNTDOWN_MS = 3000;
const HOST_AUTO_PAUSE_MS = 10_000;
const HOST_ABANDON_END_MS = 5 * 60 * 1000;
const AUTO_ADVANCE_RESULT_MS = 4000;
const AUTO_ADVANCE_LEADERBOARD_MS = 5000;
/** Upper bound on player summaries sent in a single broadcast/snapshot payload. */
export const MAX_BROADCAST_PLAYERS = 100;

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic per-player, per-question option order: display index -> canonical index. */
function buildOptionOrder(seedText: string, count: number): number[] {
  const order = Array.from({ length: count }, (_, idx) => idx);
  if (count <= 1) return order;
  const random = mulberry32(hashString(seedText));
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  return order;
}

function generateToken(prefix: string): string {
  const rand =
    typeof globalThis.crypto !== "undefined" && "randomUUID" in globalThis.crypto
      ? globalThis.crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
  return `${prefix}_${rand}`;
}

export class Room {
  public readonly code: string;
  public readonly quiz: Quiz;
  public readonly hostToken: string;
  public readonly createdAt: number;
  private readonly timers: ClockAndTimers;
  private onEvent: RoomEventListener | undefined;
  private passwordHash: string | undefined;

  public phase: RoomPhase = "LOBBY";
  public locked = false;
  public hostConnected = true;
  public hostSocketId: string | null = null;
  public lastActivityAt: number;
  public endedAt: number | null = null;
  public gameStartedAt: number | null = null;

  public paused = false;
  public pauseReason: "host_paused" | "host_disconnected" | undefined;
  public pausedAt: number | null = null;
  public remainingMsWhenPaused: number | undefined;
  public hostDisconnectedAt: number | null = null;
  public autoAdvanceAt: number | null = null;

  public currentQuestionIndex = -1;
  public countdownStartedAt: number | null = null;
  public countdownEndsAt: number | null = null;
  public questionStartedAt: number | null = null;
  public questionEndsAt: number | null = null;

  private participants = new Map<string, RoomParticipant>();
  private socketToParticipantId = new Map<string, string>();
  private spectatorSocketIds = new Set<string>();
  private answers = new Map<number, Map<string, StoredAnswer>>();

  private phaseTimer: ReturnType<ClockAndTimers["setTimeout"]> | undefined;
  private hostAutoPauseTimer: ReturnType<ClockAndTimers["setTimeout"]> | undefined;
  private hostAbandonTimer: ReturnType<ClockAndTimers["setTimeout"]> | undefined;
  private autoAdvanceTimer: ReturnType<ClockAndTimers["setTimeout"]> | undefined;
  private disposed = false;

  public isDisposed(): boolean {
    return this.disposed;
  }

  private settings: Omit<RoomSettings, "password">;
  private lastResult: QuestionResultPayload | undefined;
  private lastPerPlayerResult = new Map<string, PerPlayerQuestionResult>();

  constructor(options: RoomInitOptions) {
    this.code = options.code;
    this.quiz = options.quiz;
    this.hostToken = options.hostToken;
    this.timers = options.timers;
    this.onEvent = options.onEvent;
    this.passwordHash = options.passwordHash;
    this.createdAt = options.createdAt ?? this.timers.now();
    this.lastActivityAt = this.createdAt;
    this.settings = {
      autoAdvance: false,
      showLeaderboardEachRound: true,
      isPublic: false,
      shuffleOptions: false,
      ...options.settings,
    };
  }

  setEventListener(listener: RoomEventListener | undefined): void {
    this.onEvent = listener;
  }

  private emit<K extends keyof RoomEventMap>(type: K, payload: RoomEventMap[K]): void {
    this.onEvent?.({ type, payload } as RoomEvent);
  }

  private touch(): void {
    this.lastActivityAt = this.timers.now();
  }

  public get totalQuestions(): number {
    return this.quiz.questions.length;
  }

  public get currentQuestion() {
    return this.quiz.questions[this.currentQuestionIndex];
  }

  public getPlayerCount(): number {
    let count = 0;
    for (const p of this.participants.values()) {
      if (p.role === "player") count += 1;
    }
    return count;
  }

  public getSpectatorCount(): number {
    let count = 0;
    for (const p of this.participants.values()) {
      if (p.role === "spectator") count += 1;
    }
    return count;
  }

  public getConnectedParticipantCount(): number {
    let count = 0;
    for (const p of this.participants.values()) {
      if (p.connected) count += 1;
    }
    return count;
  }

  public getParticipants(): RoomParticipant[] {
    return Array.from(this.participants.values());
  }

  public getParticipant(playerId: string): RoomParticipant | undefined {
    return this.participants.get(playerId);
  }

  public getParticipantBySocket(socketId: string): RoomParticipant | undefined {
    const id = this.socketToParticipantId.get(socketId);
    return id ? this.participants.get(id) : undefined;
  }

  public getPublicSettings(): PublicRoomSettings {
    return {
      autoAdvance: this.settings.autoAdvance,
      showLeaderboardEachRound: this.settings.showLeaderboardEachRound,
      isPublic: this.settings.isPublic,
      shuffleOptions: this.settings.shuffleOptions,
      hasPassword: Boolean(this.passwordHash),
    };
  }

  public getSettings(): RoomSettings {
    return this.settings;
  }

  public hasPassword(): boolean {
    return Boolean(this.passwordHash);
  }

  public getPasswordHash(): string | undefined {
    return this.passwordHash;
  }

  public setPasswordHash(hash: string | undefined): void {
    this.touch();
    this.passwordHash = hash;
    this.emitLobbyUpdate();
  }

  public async verifyPassword(password: string | undefined): Promise<boolean> {
    if (!this.passwordHash) return true;
    if (!password) return false;
    try {
      return await bcrypt.compare(password, this.passwordHash);
    } catch {
      return false;
    }
  }

  public addParticipant(
    input: RoomCreateParticipantInput,
  ): RoomCreateParticipantResult | RoomJoinError {
    this.touch();
    const role = input.role ?? "player";

    if (this.phase === "ENDED") {
      return {
        ok: false,
        code: "room_ended",
        message: "This game has already wrapped up.",
      };
    }

    if (this.locked && this.phase === "LOBBY") {
      return {
        ok: false,
        code: "room_locked",
        message: "This room is locked right now.",
      };
    }

    const existingPlayerNames = this.getParticipants()
      .filter((p) => p.role === "player")
      .map((p) => p.name);
    const name =
      role === "player"
        ? resolveUniquePlayerName(input.name, existingPlayerNames)
        : sanitizePlayerName(input.name);

    const id = generateToken(role === "spectator" ? "spec" : "ply");
    const reconnectToken = generateToken("rt");
    const socketId = input.socketId ?? null;

    const participant: RoomParticipant = {
      id,
      role,
      name,
      avatarSeed: input.avatarSeed || `fun-emoji:${name}`,
      reconnectToken,
      socketId,
      connected: true,
      joinedAt: this.timers.now(),
      score: 0,
      streak: 0,
      correctCount: 0,
      answeredCount: 0,
      totalResponseMs: 0,
      rank: this.getPlayerCount() + 1,
      joinedLate: this.phase !== "LOBBY" && role === "player",
    };

    this.participants.set(id, participant);
    if (socketId) {
      this.socketToParticipantId.set(socketId, id);
    }

    // Keep ranks consistent after adding a player
    this.recomputeRanks(false);
    this.emitLobbyUpdate();
    return { ok: true, participant, reconnectToken };
  }

  public rejoinParticipant(
    playerId: string,
    reconnectToken: string,
    socketId: string,
  ): { ok: true; participant: RoomParticipant } | { ok: false; message: string } {
    this.touch();
    const participant = this.participants.get(playerId);
    if (!participant || participant.reconnectToken !== reconnectToken) {
      return { ok: false, message: "That session is no longer valid. Rejoin from the lobby." };
    }

    if (participant.socketId && participant.socketId !== socketId) {
      this.socketToParticipantId.delete(participant.socketId);
    }

    participant.socketId = socketId;
    participant.connected = true;
    this.socketToParticipantId.set(socketId, participant.id);

    if (this.phase === "LOBBY") {
      this.emitLobbyUpdate();
    }

    return { ok: true, participant };
  }

  public rejoinHost(socketId: string): void {
    this.touch();
    this.clearHostTimers();
    this.hostSocketId = socketId;
    this.hostConnected = true;
    this.hostDisconnectedAt = null;

    if (this.paused && this.pauseReason === "host_disconnected") {
      this.resume();
    }
  }

  public handleHostConnect(socketId: string): void {
    this.hostSocketId = socketId;
    this.hostConnected = true;
    this.hostDisconnectedAt = null;
    this.touch();
  }

  public handleHostDisconnect(socketId?: string): void {
    if (this.phase === "ENDED") return;
    if (socketId && this.hostSocketId && this.hostSocketId !== socketId) {
      // Stale socket from a previous host tab - ignore
      return;
    }

    this.touch();
    this.hostSocketId = null;
    this.hostConnected = false;
    this.hostDisconnectedAt = this.timers.now();
    this.clearHostTimers();

    this.hostAutoPauseTimer = this.timers.setTimeout(() => {
      this.hostAutoPauseTimer = undefined;
      if (
        !this.hostConnected &&
        this.phase !== "ENDED" &&
        !this.paused &&
        isPausablePhase(this.phase)
      ) {
        this.pause("host_disconnected");
      }
    }, HOST_AUTO_PAUSE_MS);

    this.hostAbandonTimer = this.timers.setTimeout(() => {
      this.hostAbandonTimer = undefined;
      if (!this.hostConnected && this.phase !== "ENDED") {
        this.end();
        this.emit("room:ended_disposed", { reason: "host_abandoned" });
      }
    }, HOST_ABANDON_END_MS);
  }

  public handleSocketDisconnect(socketId: string): RoomParticipant | undefined {
    this.touch();
    const participant = this.getParticipantBySocket(socketId);
    if (!participant) {
      return undefined;
    }

    participant.connected = false;
    participant.socketId = null;
    this.socketToParticipantId.delete(socketId);
    this.spectatorSocketIds.delete(socketId);

    if (this.phase === "LOBBY") {
      this.emitLobbyUpdate();
    }

    return participant;
  }

  public setLocked(locked: boolean): void {
    this.touch();
    this.locked = locked;
    this.emitLobbyUpdate();
  }

  public updateSettings(
    patch: Partial<
      Pick<RoomSettings, "autoAdvance" | "showLeaderboardEachRound" | "isPublic" | "shuffleOptions">
    >,
  ): void {
    this.touch();
    if (typeof patch.autoAdvance === "boolean") {
      this.settings.autoAdvance = patch.autoAdvance;
    }
    if (typeof patch.showLeaderboardEachRound === "boolean") {
      this.settings.showLeaderboardEachRound = patch.showLeaderboardEachRound;
    }
    if (typeof patch.isPublic === "boolean") {
      this.settings.isPublic = patch.isPublic;
    }
    // Option order can only change while everyone is still in the lobby.
    if (typeof patch.shuffleOptions === "boolean" && this.phase === "LOBBY") {
      this.settings.shuffleOptions = patch.shuffleOptions;
    }
    this.emitLobbyUpdate();
  }

  public kick(playerId: string): boolean {
    this.touch();
    const participant = this.participants.get(playerId);
    if (!participant || participant.role !== "player") {
      return false;
    }

    if (participant.socketId) {
      this.socketToParticipantId.delete(participant.socketId);
    }
    const kickedSocketId = participant.socketId;
    this.participants.delete(playerId);
    this.recomputeRanks(false);
    this.emit("player:kicked", { playerId, socketId: kickedSocketId });
    this.emitLobbyUpdate();

    if (this.phase === "QUESTION_ACTIVE" && !this.paused) {
      this.checkAllConnectedAnswered();
    }

    return true;
  }

  // -------------------------------------------------------------------------
  // Host Game Controls
  // -------------------------------------------------------------------------

  public start(): boolean {
    if (this.phase !== "LOBBY") return false;
    if (this.totalQuestions === 0) return false;
    this.touch();
    if (this.gameStartedAt === null) {
      this.gameStartedAt = this.timers.now();
    }
    this.beginCountdown(0);
    return true;
  }

  private beginCountdown(questionIndex: number): void {
    this.clearPhaseTimer();
    this.clearAutoAdvanceTimer();
    this.currentQuestionIndex = questionIndex;
    this.paused = false;
    this.pauseReason = undefined;
    this.pausedAt = null;
    this.remainingMsWhenPaused = undefined;
    this.lastResult = undefined;
    this.lastPerPlayerResult.clear();

    const now = this.timers.now();
    this.countdownStartedAt = now;
    this.countdownEndsAt = now + COUNTDOWN_MS;
    this.questionStartedAt = null;
    this.questionEndsAt = null;
    this.transitionTo("COUNTDOWN");

    const payload: GameCountdownPayload = {
      startsAt: this.countdownStartedAt,
      endsAt: this.countdownEndsAt,
      questionIndex,
      totalQuestions: this.totalQuestions,
    };
    this.emit("game:countdown", payload);

    this.phaseTimer = this.timers.setTimeout(() => {
      this.phaseTimer = undefined;
      if (this.phase === "COUNTDOWN" && !this.paused) {
        this.enterQuestionActive();
      }
    }, COUNTDOWN_MS);
  }

  private enterQuestionActive(): void {
    this.clearPhaseTimer();
    const question = this.currentQuestion;
    if (!question) {
      this.enterPodium();
      return;
    }

    const now = this.timers.now();
    const limitMs = question.timeLimitS * 1000;
    this.questionStartedAt = now;
    this.questionEndsAt = now + limitMs;
    this.transitionTo("QUESTION_ACTIVE");

    const publicQuestion = this.getPublicQuestion();
    if (publicQuestion) {
      this.emit("question:show", publicQuestion);
    }
    this.emitProgress();

    // Schedule close at limit + 300ms grace window
    this.phaseTimer = this.timers.setTimeout(() => {
      this.phaseTimer = undefined;
      if (this.phase === "QUESTION_ACTIVE" && !this.paused) {
        this.finalizeCurrentQuestion();
      }
    }, limitMs + ANSWER_GRACE_MS);
  }

  public next(): boolean {
    if (this.phase === "ENDED") return false;
    this.touch();
    this.clearAutoAdvanceTimer();

    switch (this.phase) {
      case "LOBBY":
        return this.start();
      case "COUNTDOWN":
        this.enterQuestionActive();
        return true;
      case "QUESTION_ACTIVE":
        this.finalizeCurrentQuestion();
        return true;
      case "QUESTION_RESULT": {
        if (this.settings.showLeaderboardEachRound) {
          this.enterLeaderboard();
        } else {
          this.advanceToNextQuestionOrPodium();
        }
        return true;
      }
      case "LEADERBOARD":
        this.advanceToNextQuestionOrPodium();
        return true;
      case "PODIUM":
        this.enterEnded();
        return true;
      default:
        return false;
    }
  }

  public skip(): boolean {
    if (this.phase === "ENDED") return false;
    this.touch();
    this.clearAutoAdvanceTimer();

    if (this.phase === "COUNTDOWN" || this.phase === "QUESTION_ACTIVE") {
      this.finalizeCurrentQuestion();
      this.markCurrentQuestionSkipped();
      this.advanceToNextQuestionOrPodium();
      return true;
    }

    if (this.phase === "QUESTION_RESULT" || this.phase === "LEADERBOARD") {
      this.advanceToNextQuestionOrPodium();
      return true;
    }

    if (this.phase === "PODIUM") {
      return this.next();
    }

    return false;
  }

  private markCurrentQuestionSkipped(): void {
    // Skipping discards points awarded during this question so the question doesn't count
    const records = this.answers.get(this.currentQuestionIndex);
    if (!records) return;
    for (const rec of records.values()) {
      const p = this.participants.get(rec.playerId);
      if (p && rec.accepted) {
        p.score = Math.max(0, p.score - rec.points);
        p.correctCount = Math.max(0, p.correctCount - (rec.correct ? 1 : 0));
        p.answeredCount = Math.max(0, p.answeredCount - 1);
        p.streak = Math.max(0, rec.streak - 1);
      }
    }
    records.clear();
    this.recomputeRanks(false);
  }

  private finalizeCurrentQuestion(): void {
    this.clearPhaseTimer();
    const question = this.currentQuestion;
    const qIdx = this.currentQuestionIndex;
    if (!question || qIdx < 0) return;

    const records = this.answers.get(qIdx) ?? new Map<string, StoredAnswer>();
    const distribution = new Array<number>(question.options.length).fill(0);

    const perPlayerList: PerPlayerQuestionResult[] = [];

    for (const p of this.participants.values()) {
      if (p.role !== "player") continue;

      const rec = records.get(p.id);
      if (rec && rec.accepted) {
        for (const pick of rec.choice) {
          if (pick >= 0 && pick < distribution.length) {
            distribution[pick] = (distribution[pick] ?? 0) + 1;
          }
        }
        const entry: PerPlayerQuestionResult = {
          playerId: p.id,
          correct: rec.correct,
          pointsGained: rec.points,
          streak: p.streak,
          totalScore: p.score,
          responseMs: rec.responseMs,
          choice: rec.choice,
        };
        perPlayerList.push(entry);
        this.lastPerPlayerResult.set(p.id, entry);
      } else {
        // Unanswered players lose their streak and receive 0 points
        p.streak = 0;
        const entry: PerPlayerQuestionResult = {
          playerId: p.id,
          correct: false,
          pointsGained: 0,
          streak: 0,
          totalScore: p.score,
          responseMs: null,
          choice: [],
        };
        perPlayerList.push(entry);
        this.lastPerPlayerResult.set(p.id, entry);
      }
    }

    this.recomputeRanks(true);

    const hostPayload: QuestionResultPayload = {
      questionIndex: qIdx,
      correct: [...question.correct],
      distribution,
      perPlayer: perPlayerList,
    };
    this.lastResult = hostPayload;
    this.transitionTo("QUESTION_RESULT");
    this.emit("question:result", {
      host: hostPayload,
      perPlayer: this.lastPerPlayerResult,
    });

    if (this.settings.autoAdvance) {
      const delay = AUTO_ADVANCE_RESULT_MS;
      this.autoAdvanceAt = this.timers.now() + delay;
      this.autoAdvanceTimer = this.timers.setTimeout(() => {
        this.autoAdvanceTimer = undefined;
        this.autoAdvanceAt = null;
        if (this.phase === "QUESTION_RESULT" && !this.paused) {
          this.next();
        }
      }, delay);
    }
  }

  private enterLeaderboard(): void {
    this.clearPhaseTimer();
    this.transitionTo("LEADERBOARD");
    this.emit("leaderboard:update", {
      top: this.getPlayerSummaries().slice(0, 10),
    });

    if (this.settings.autoAdvance) {
      const delay = AUTO_ADVANCE_LEADERBOARD_MS;
      this.autoAdvanceAt = this.timers.now() + delay;
      this.autoAdvanceTimer = this.timers.setTimeout(() => {
        this.autoAdvanceTimer = undefined;
        this.autoAdvanceAt = null;
        if (this.phase === "LEADERBOARD" && !this.paused) {
          this.next();
        }
      }, delay);
    }
  }

  private advanceToNextQuestionOrPodium(): void {
    const nextIndex = this.currentQuestionIndex + 1;
    if (nextIndex < this.totalQuestions) {
      this.beginCountdown(nextIndex);
    } else {
      this.enterPodium();
    }
  }

  private enterPodium(): void {
    this.clearPhaseTimer();
    this.clearAutoAdvanceTimer();
    this.recomputeRanks(false);
    this.transitionTo("PODIUM");
    this.emit("game:podium", this.buildGameEndedPayload());
  }

  private enterEnded(): void {
    if (this.phase === "ENDED") return;
    this.clearPhaseTimer();
    this.clearAutoAdvanceTimer();
    this.clearHostTimers();
    this.paused = false;
    this.pauseReason = undefined;
    this.pausedAt = null;
    this.remainingMsWhenPaused = undefined;
    this.hostDisconnectedAt = null;
    this.phase = "ENDED";
    this.endedAt = this.timers.now();
    this.emit("game:ended", this.buildGameEndedPayload());
  }

  public end(): void {
    if (this.phase === "ENDED") return;
    this.touch();
    this.enterEnded();
  }

  public pause(reason: "host_paused" | "host_disconnected" = "host_paused"): boolean {
    if (this.phase === "ENDED" || this.paused) return false;
    if (!isPausablePhase(this.phase)) return false;

    this.touch();
    const now = this.timers.now();
    let remaining = 0;

    if (this.phase === "COUNTDOWN" && this.countdownEndsAt !== null) {
      remaining = Math.max(0, this.countdownEndsAt - now);
    } else if (this.phase === "QUESTION_ACTIVE" && this.questionEndsAt !== null) {
      remaining = Math.max(0, this.questionEndsAt + ANSWER_GRACE_MS - now);
    }

    this.clearPhaseTimer();
    this.clearAutoAdvanceTimer();
    this.paused = true;
    this.pauseReason = reason;
    this.pausedAt = now;
    this.remainingMsWhenPaused = remaining;

    this.emit("game:paused", {
      pausedAt: now,
      remainingMs: remaining,
      reason,
    });
    return true;
  }

  public resume(): boolean {
    if (this.phase === "ENDED") return false;
    if (!this.paused) return false;

    const now = this.timers.now();
    const remaining = this.remainingMsWhenPaused ?? 0;
    const grace = ANSWER_GRACE_MS;

    let pausedAt = this.pausedAt;
    if (pausedAt === null) {
      // Backward compatibility for rooms serialized before pausedAt existed.
      if (this.phase === "COUNTDOWN" && this.countdownEndsAt !== null) {
        pausedAt = this.countdownEndsAt - remaining;
      } else if (this.phase === "QUESTION_ACTIVE" && this.questionEndsAt !== null) {
        pausedAt = this.questionEndsAt + grace - remaining;
      } else {
        pausedAt = now;
      }
    }
    const pausedDuration = Math.max(0, now - pausedAt);

    this.touch();

    if (this.phase === "COUNTDOWN" && this.countdownEndsAt !== null) {
      this.countdownStartedAt = (this.countdownStartedAt ?? now) + pausedDuration;
      this.countdownEndsAt = now + remaining;
      this.phaseTimer = this.timers.setTimeout(() => {
        this.phaseTimer = undefined;
        if (this.phase === "COUNTDOWN" && !this.paused) {
          this.enterQuestionActive();
        }
      }, remaining);
    } else if (this.phase === "QUESTION_ACTIVE" && this.questionEndsAt !== null) {
      // Shift both the scoring start and the displayed end by the paused duration.
      this.questionStartedAt = (this.questionStartedAt ?? now) + pausedDuration;
      const remainingLimit = Math.max(0, remaining - grace);
      this.questionEndsAt = now + remainingLimit;
      this.phaseTimer = this.timers.setTimeout(() => {
        this.phaseTimer = undefined;
        if (this.phase === "QUESTION_ACTIVE" && !this.paused) {
          this.finalizeCurrentQuestion();
        }
      }, remaining);
    }

    this.paused = false;
    this.pauseReason = undefined;
    this.pausedAt = null;
    this.remainingMsWhenPaused = undefined;

    const resumedEndsAt =
      this.phase === "COUNTDOWN" ? (this.countdownEndsAt ?? now) : (this.questionEndsAt ?? now);
    this.emit("game:resumed", { endsAt: resumedEndsAt });

    return true;
  }

  // -------------------------------------------------------------------------
  // Answer Submission
  // -------------------------------------------------------------------------

  public submitAnswer(playerId: string, payload: AnswerSubmitPayload): AnswerAckPayload {
    this.touch();
    const participant = this.participants.get(playerId);
    if (!participant) {
      return { accepted: false, reason: "not_in_room" };
    }
    if (participant.role === "spectator") {
      return { accepted: false, reason: "spectator" };
    }
    if (this.phase !== "QUESTION_ACTIVE" || this.paused) {
      return { accepted: false, reason: "invalid_phase" };
    }
    if (payload.questionIndex !== this.currentQuestionIndex) {
      return { accepted: false, reason: "invalid_phase" };
    }

    const question = this.currentQuestion;
    if (!question || this.questionStartedAt === null) {
      return { accepted: false, reason: "invalid_phase" };
    }

    // Validate displayed choice indices, then map them back to canonical positions.
    const displayedChoice = Array.from(new Set(payload.choice));
    const outOfBounds = displayedChoice.some((c) => c < 0 || c >= question.options.length);
    if (outOfBounds || displayedChoice.length === 0) {
      return { accepted: false, reason: "invalid_choice" };
    }
    if (question.type !== "multi" && displayedChoice.length !== 1) {
      return { accepted: false, reason: "invalid_choice" };
    }
    const uniqueChoice = this.mapChoiceToCanonical(
      playerId,
      displayedChoice,
      payload.questionIndex,
    );
    if (uniqueChoice.length === 0) {
      return { accepted: false, reason: "invalid_choice" };
    }

    const questionAnswers =
      this.answers.get(payload.questionIndex) ?? new Map<string, StoredAnswer>();
    if (!this.answers.has(payload.questionIndex)) {
      this.answers.set(payload.questionIndex, questionAnswers);
    }

    // Duplicate gate (§7.5): first valid submission wins
    if (questionAnswers.has(playerId)) {
      return { accepted: false, reason: "duplicate" };
    }

    const receivedAt = this.timers.now();
    const { responseMs, score } = evaluateQuestionSubmission({
      question,
      choice: uniqueChoice,
      questionStartedAt: this.questionStartedAt,
      receivedAt,
      currentStreak: participant.streak,
    });

    if (!score.accepted) {
      return { accepted: false, reason: "late" };
    }

    const record: StoredAnswer = {
      playerId,
      questionIndex: payload.questionIndex,
      choice: uniqueChoice,
      receivedAt,
      responseMs,
      accepted: true,
      correct: score.isCorrect,
      points: score.points,
      streak: score.nextStreak,
    };
    questionAnswers.set(playerId, record);

    participant.score += score.points;
    participant.streak = score.nextStreak;
    participant.correctCount += score.isCorrect ? 1 : 0;
    participant.answeredCount += 1;
    participant.totalResponseMs += responseMs;
    this.recomputeRanks(false);

    const ack: AnswerAckPayload = { accepted: true };
    this.emitProgress([playerId]);
    this.checkAllConnectedAnswered();
    return ack;
  }

  private checkAllConnectedAnswered(): void {
    if (this.phase !== "QUESTION_ACTIVE" || this.paused) return;
    const connectedPlayers = this.getParticipants().filter(
      (p) => p.role === "player" && p.connected,
    );
    if (connectedPlayers.length === 0) return;
    const qAnswers = this.answers.get(this.currentQuestionIndex);
    if (!qAnswers) return;
    const allAnswered = connectedPlayers.every((p) => qAnswers.has(p.id));
    if (allAnswered) {
      this.finalizeCurrentQuestion();
    }
  }

  public getLiveDistribution(): number[] {
    const question = this.currentQuestion;
    if (!question) return [];
    const distribution = new Array<number>(question.options.length).fill(0);
    const records = this.answers.get(this.currentQuestionIndex);
    if (records) {
      for (const rec of records.values()) {
        if (!rec.accepted) continue;
        for (const pick of rec.choice) {
          if (pick >= 0 && pick < distribution.length) {
            distribution[pick] = (distribution[pick] ?? 0) + 1;
          }
        }
      }
    }
    return distribution;
  }

  private emitProgress(newlyAnsweredIds?: string[]): void {
    const qAnswers = this.answers.get(this.currentQuestionIndex);
    this.emit("question:progress", {
      answeredCount: qAnswers ? qAnswers.size : 0,
      totalPlayers: this.getPlayerCount(),
      ...(newlyAnsweredIds ? { newlyAnsweredIds } : {}),
      liveDistribution: this.getLiveDistribution(),
    });
  }

  // -------------------------------------------------------------------------
  // Snapshots & Read Models (§7.2 / §7.6)
  // -------------------------------------------------------------------------

  private getOptionOrder(
    playerId: string | undefined,
    questionIndex = this.currentQuestionIndex,
  ): number[] {
    const question = this.quiz.questions[questionIndex];
    if (!question) return [];
    const count = question.options.length;
    const identity = Array.from({ length: count }, (_, idx) => idx);
    if (!playerId || !this.settings.shuffleOptions) return identity;
    return buildOptionOrder(`${this.code}:${playerId}:${questionIndex}:${question.id}`, count);
  }

  private mapChoiceToCanonical(
    playerId: string,
    choice: number[],
    questionIndex = this.currentQuestionIndex,
  ): number[] {
    const order = this.getOptionOrder(playerId, questionIndex);
    return Array.from(new Set(choice.map((displayIndex) => order[displayIndex] ?? -1)))
      .filter((canonicalIndex) => canonicalIndex >= 0)
      .sort((a, b) => a - b);
  }

  private mapChoiceToDisplay(
    playerId: string,
    choice: number[],
    questionIndex = this.currentQuestionIndex,
  ): number[] {
    const order = this.getOptionOrder(playerId, questionIndex);
    const displayByCanonical = new Map<number, number>();
    order.forEach((canonicalIndex, displayIndex) => {
      displayByCanonical.set(canonicalIndex, displayIndex);
    });
    return choice
      .map((canonicalIndex) => displayByCanonical.get(canonicalIndex))
      .filter((displayIndex): displayIndex is number => displayIndex !== undefined)
      .sort((a, b) => a - b);
  }

  /** Strips `correct` so clients never receive the answer before reveal (§4.4). */
  public getPublicQuestion(playerId?: string): PublicQuestion | undefined {
    const question = this.currentQuestion;
    if (!question || this.questionStartedAt === null || this.questionEndsAt === null) {
      return undefined;
    }
    const order = this.getOptionOrder(playerId);
    return {
      index: this.currentQuestionIndex,
      total: this.totalQuestions,
      text: question.text,
      type: question.type,
      options: order.map((canonicalIndex) => question.options[canonicalIndex]!),
      imageUrl: question.imageUrl ?? undefined,
      timeLimitS: question.timeLimitS,
      startsAt: this.questionStartedAt,
      endsAt: this.questionEndsAt,
    };
  }

  /** Question result translated into the player's shuffled option positions. */
  public getResultForPlayer(playerId: string): QuestionResultPayload | undefined {
    const question = this.currentQuestion;
    const hostResult = this.lastResult;
    const myResult = this.lastPerPlayerResult.get(playerId);
    if (!question || !hostResult || !myResult) return undefined;
    if (hostResult.questionIndex !== this.currentQuestionIndex) return undefined;

    const order = this.getOptionOrder(playerId, hostResult.questionIndex);
    const displayByCanonical = new Map<number, number>();
    order.forEach((canonicalIndex, displayIndex) => {
      displayByCanonical.set(canonicalIndex, displayIndex);
    });
    const correct = hostResult.correct
      .map((canonicalIndex) => displayByCanonical.get(canonicalIndex))
      .filter((displayIndex): displayIndex is number => displayIndex !== undefined)
      .sort((a, b) => a - b);
    const distribution = order.map(
      (canonicalIndex) => hostResult.distribution[canonicalIndex] ?? 0,
    );
    const choice = this.mapChoiceToDisplay(playerId, myResult.choice, hostResult.questionIndex);

    return {
      questionIndex: hostResult.questionIndex,
      correct,
      distribution,
      you: { ...myResult, choice },
    };
  }

  private recomputeRanks(recordPrevious: boolean): void {
    const players = Array.from(this.participants.values()).filter((p) => p.role === "player");
    players.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.joinedAt !== b.joinedAt) return a.joinedAt - b.joinedAt;
      return a.id.localeCompare(b.id);
    });

    players.forEach((p, idx) => {
      const newRank = idx + 1;
      if (recordPrevious && p.rank !== newRank) {
        p.previousRank = p.rank;
      } else if (recordPrevious && p.previousRank === undefined) {
        p.previousRank = newRank;
      }
      p.rank = newRank;
    });
  }

  public getPlayerSummaries(limit?: number) {
    const players = Array.from(this.participants.values())
      .filter((p) => p.role === "player")
      .sort((a, b) => a.rank - b.rank)
      .slice(0, limit);

    return players.map((p) => ({
      id: p.id,
      name: p.name,
      avatarSeed: p.avatarSeed,
      score: p.score,
      streak: p.streak,
      connected: p.connected,
      rank: p.rank,
      previousRank: p.previousRank,
    }));
  }

  public getLobbyUpdate(): LobbyUpdatePayload {
    return {
      players: this.getPlayerSummaries(MAX_BROADCAST_PLAYERS),
      totalPlayers: this.getPlayerCount(),
      spectatorCount: this.getSpectatorCount(),
      locked: this.locked,
      settings: this.getPublicSettings(),
    };
  }

  private emitLobbyUpdate(): void {
    this.emit("lobby:update", this.getLobbyUpdate());
  }

  public getProgress(): QuestionProgressPayload {
    const qAnswers = this.answers.get(this.currentQuestionIndex);
    const answeredIds = qAnswers ? Array.from(qAnswers.keys()) : [];
    return {
      answeredCount: answeredIds.length,
      totalPlayers: this.getPlayerCount(),
      answeredIds,
    };
  }

  public hasParticipantAnswered(playerId: string): boolean {
    return Boolean(this.answers.get(this.currentQuestionIndex)?.has(playerId));
  }

  public getSubmittedChoice(playerId: string): number[] | undefined {
    return this.answers.get(this.currentQuestionIndex)?.get(playerId)?.choice;
  }

  public getLeaderboardForParticipant(playerId?: string): LeaderboardUpdatePayload {
    const top = this.getPlayerSummaries(MAX_BROADCAST_PLAYERS);
    if (!playerId) {
      return { top };
    }
    const p = this.participants.get(playerId);
    if (!p) return { top };
    return {
      top,
      you: {
        rank: p.rank,
        previousRank: p.previousRank,
        score: p.score,
        streak: p.streak,
      },
    };
  }

  public getLastResultForHost(): QuestionResultPayload | undefined {
    return this.lastResult;
  }

  public getLastResultForPlayer(playerId: string): PerPlayerQuestionResult | undefined {
    return this.lastPerPlayerResult.get(playerId);
  }

  public buildGameEndedPayload(): GameEndedPayload {
    const allPlayers = this.getPlayerSummaries();
    const leaderboard = allPlayers.slice(0, MAX_BROADCAST_PLAYERS);
    const podium: PodiumEntry[] = allPlayers.slice(0, 3).map((p, idx) => ({
      place: idx + 1,
      playerId: p.id,
      name: p.name,
      avatarSeed: p.avatarSeed,
      score: p.score,
      correctCount: this.participants.get(p.id)?.correctCount ?? 0,
      totalQuestions: Math.max(1, this.totalQuestions),
    }));

    const players = Array.from(this.participants.values()).filter((p) => p.role === "player");
    const answeredTotal = players.reduce((sum, p) => sum + p.answeredCount, 0);
    const correctTotal = players.reduce((sum, p) => sum + p.correctCount, 0);
    const averageAccuracy = answeredTotal > 0 ? correctTotal / answeredTotal : 0;

    return {
      podium,
      leaderboard,
      stats: {
        totalQuestions: this.totalQuestions,
        totalPlayers: players.length,
        averageAccuracy,
      },
    };
  }

  public exportSerializableState(): SerializedRoomState {
    return {
      code: this.code,
      quiz: this.quiz,
      hostToken: this.hostToken,
      passwordHash: this.passwordHash,
      createdAt: this.createdAt,
      lastActivityAt: this.lastActivityAt,
      endedAt: this.endedAt,
      gameStartedAt: this.gameStartedAt,
      phase: this.phase,
      locked: this.locked,
      hostConnected: this.hostConnected,
      paused: this.paused,
      pauseReason: this.pauseReason,
      pausedAt: this.pausedAt,
      remainingMsWhenPaused: this.remainingMsWhenPaused,
      hostDisconnectedAt: this.hostDisconnectedAt,
      autoAdvanceAt: this.autoAdvanceAt,
      currentQuestionIndex: this.currentQuestionIndex,
      countdownStartedAt: this.countdownStartedAt,
      countdownEndsAt: this.countdownEndsAt,
      questionStartedAt: this.questionStartedAt,
      questionEndsAt: this.questionEndsAt,
      settings: { ...this.settings },
      participants: Array.from(this.participants.values()).map((p) => ({ ...p })),
      answers: Array.from(this.answers.entries()).map(([questionIndex, records]) => ({
        questionIndex,
        records: Array.from(records.values()).map((r) => ({
          ...r,
          choice: [...r.choice],
        })),
      })),
      lastResult: this.lastResult,
      lastPerPlayerResults: Array.from(this.lastPerPlayerResult.entries()).map(
        ([playerId, result]) => ({ playerId, result }),
      ),
    };
  }

  public static fromSerializableState(
    state: SerializedRoomState,
    timers: ClockAndTimers,
    onEvent?: RoomEventListener,
    options: { restoreTimers?: boolean } = {},
  ): Room {
    const room = new Room({
      code: state.code,
      quiz: state.quiz,
      hostToken: state.hostToken,
      timers,
      onEvent,
      settings: state.settings,
      passwordHash: state.passwordHash,
      createdAt: state.createdAt,
    });
    room.lastActivityAt = state.lastActivityAt;
    room.endedAt = state.endedAt;
    room.gameStartedAt = state.gameStartedAt;
    room.phase = state.phase;
    room.locked = state.locked;
    room.paused = state.paused;
    room.pauseReason = state.pauseReason;
    room.pausedAt = state.pausedAt ?? null;
    room.remainingMsWhenPaused = state.remainingMsWhenPaused;
    room.autoAdvanceAt = state.autoAdvanceAt ?? null;
    room.currentQuestionIndex = state.currentQuestionIndex;
    room.countdownStartedAt = state.countdownStartedAt;
    room.countdownEndsAt = state.countdownEndsAt;
    room.questionStartedAt = state.questionStartedAt;
    room.questionEndsAt = state.questionEndsAt;
    room.settings = { ...room.settings, ...state.settings };

    const restoring = options.restoreTimers !== false;
    if (restoring) {
      // A hydrated instance has no live sockets until clients rejoin. Mark
      // everyone disconnected so host-abandon and auto-pause timers can recover
      // after a restart instead of keeping ghost connections alive.
      room.hostConnected = false;
      room.hostSocketId = null;
      room.hostDisconnectedAt = state.hostDisconnectedAt ?? state.lastActivityAt;
      room.participants = new Map(
        state.participants.map((p) => [p.id, { ...p, socketId: null, connected: false }]),
      );
    } else {
      room.hostConnected = state.hostConnected;
      room.hostSocketId = null;
      room.hostDisconnectedAt = state.hostDisconnectedAt ?? null;
      room.participants = new Map(state.participants.map((p) => [p.id, { ...p, socketId: null }]));
    }

    room.socketToParticipantId = new Map();
    room.answers = new Map(
      state.answers.map(({ questionIndex, records }) => [
        questionIndex,
        new Map(
          records.map((record) => [record.playerId, { ...record, choice: [...record.choice] }]),
        ),
      ]),
    );
    room.lastResult = state.lastResult;
    room.lastPerPlayerResult = new Map(
      state.lastPerPlayerResults.map(({ playerId, result }) => [playerId, result]),
    );

    if (restoring) {
      room.scheduleRestoredTimers();
    }
    return room;
  }

  private scheduleRestoredTimers(): void {
    if (this.disposed || this.phase === "ENDED") return;
    const now = this.timers.now();

    if (!this.hostConnected) {
      const disconnectedAt = this.hostDisconnectedAt ?? now;
      if (!this.paused && isPausablePhase(this.phase)) {
        const pauseDelay = Math.max(0, disconnectedAt + HOST_AUTO_PAUSE_MS - now);
        this.hostAutoPauseTimer = this.timers.setTimeout(() => {
          this.hostAutoPauseTimer = undefined;
          if (
            !this.disposed &&
            !this.hostConnected &&
            this.phase !== "ENDED" &&
            !this.paused &&
            isPausablePhase(this.phase)
          ) {
            this.pause("host_disconnected");
          }
        }, pauseDelay);
      }

      const abandonDelay = Math.max(0, disconnectedAt + HOST_ABANDON_END_MS - now);
      this.hostAbandonTimer = this.timers.setTimeout(() => {
        this.hostAbandonTimer = undefined;
        if (!this.disposed && !this.hostConnected && this.phase !== "ENDED") {
          this.end();
          this.emit("room:ended_disposed", { reason: "host_abandoned" });
        }
      }, abandonDelay);
    }

    if (this.paused) return;

    switch (this.phase) {
      case "COUNTDOWN": {
        const delay = Math.max(0, (this.countdownEndsAt ?? now) - now);
        this.phaseTimer = this.timers.setTimeout(() => {
          this.phaseTimer = undefined;
          if (!this.disposed && this.phase === "COUNTDOWN" && !this.paused) {
            this.enterQuestionActive();
          }
        }, delay);
        break;
      }
      case "QUESTION_ACTIVE": {
        const delay = Math.max(0, (this.questionEndsAt ?? now) + ANSWER_GRACE_MS - now);
        this.phaseTimer = this.timers.setTimeout(() => {
          this.phaseTimer = undefined;
          if (!this.disposed && this.phase === "QUESTION_ACTIVE" && !this.paused) {
            this.finalizeCurrentQuestion();
          }
        }, delay);
        break;
      }
      case "QUESTION_RESULT": {
        if (this.settings.autoAdvance) {
          const delay = Math.max(0, (this.autoAdvanceAt ?? now + AUTO_ADVANCE_RESULT_MS) - now);
          this.autoAdvanceTimer = this.timers.setTimeout(() => {
            this.autoAdvanceTimer = undefined;
            this.autoAdvanceAt = null;
            if (!this.disposed && this.phase === "QUESTION_RESULT" && !this.paused) {
              this.next();
            }
          }, delay);
        }
        break;
      }
      case "LEADERBOARD": {
        if (this.settings.autoAdvance) {
          const delay = Math.max(
            0,
            (this.autoAdvanceAt ?? now + AUTO_ADVANCE_LEADERBOARD_MS) - now,
          );
          this.autoAdvanceTimer = this.timers.setTimeout(() => {
            this.autoAdvanceTimer = undefined;
            this.autoAdvanceAt = null;
            if (!this.disposed && this.phase === "LEADERBOARD" && !this.paused) {
              this.next();
            }
          }, delay);
        }
        break;
      }
      default:
        break;
    }
  }

  public buildPersistableGame(): SaveGameInput {
    const players = Array.from(this.participants.values())
      .filter((p) => p.role === "player")
      .sort((a, b) => a.rank - b.rank);

    const totalQuestions = this.totalQuestions;
    const answers: SaveGameInput["answers"] = [];

    for (const player of players) {
      for (let questionIdx = 0; questionIdx < totalQuestions; questionIdx++) {
        const stored = this.answers.get(questionIdx)?.get(player.id);
        if (stored && stored.accepted) {
          answers.push({
            playerId: player.id,
            questionIdx,
            choice: [...stored.choice],
            correct: stored.correct,
            responseMs: stored.responseMs,
            points: stored.points,
          });
        } else {
          // Full player × question matrix so accuracy & hardest-question stats include unanswered slots
          answers.push({
            playerId: player.id,
            questionIdx,
            choice: [],
            correct: false,
            responseMs: -1,
            points: 0,
          });
        }
      }
    }

    return {
      ownerKey: this.quiz.ownerKey,
      quizId: this.quiz.id,
      quizTitle: this.quiz.title,
      code: this.code,
      startedAt: this.gameStartedAt ?? this.createdAt,
      endedAt: this.endedAt ?? this.timers.now(),
      totalQuestions,
      questionPrompts: this.quiz.questions.map((q) => q.text),
      players: players.map((p) => ({
        id: p.id,
        name: p.name,
        avatarSeed: p.avatarSeed,
        finalScore: p.score,
        finalRank: p.rank,
        historyTokenHash: createHash("sha256").update(p.reconnectToken).digest("hex"),
      })),
      answers,
    };
  }

  public getSnapshotForHost(): RoomStateSnapshot {
    const base = this.buildBaseSnapshot("host");
    return {
      ...base,
      countdown:
        this.phase === "COUNTDOWN" &&
        this.countdownStartedAt !== null &&
        this.countdownEndsAt !== null
          ? {
              startsAt: this.countdownStartedAt,
              endsAt: this.countdownEndsAt,
              questionIndex: this.currentQuestionIndex,
              totalQuestions: this.totalQuestions,
            }
          : undefined,
      currentQuestion: this.getPublicQuestion(),
      answeredCount: this.getProgress().answeredCount,
      totalPlayers: this.getPlayerCount(),
      answeredIds: this.getProgress().answeredIds,
      liveDistribution: this.getLiveDistribution(),
      lastResult: this.lastResult,
      leaderboard: { top: this.getPlayerSummaries(MAX_BROADCAST_PLAYERS) },
      ended:
        this.phase === "ENDED" || this.phase === "PODIUM"
          ? this.buildGameEndedPayload()
          : undefined,
    };
  }

  public getSnapshotForSpectator(): RoomStateSnapshot {
    return {
      ...this.getSnapshotForHost(),
      role: "spectator",
    };
  }

  public getSnapshotForPlayer(playerId: string): RoomStateSnapshot {
    const p = this.participants.get(playerId);
    const base = this.buildBaseSnapshot("player");
    const myResult = this.lastPerPlayerResult.get(playerId);

    return {
      ...base,
      countdown:
        this.phase === "COUNTDOWN" &&
        this.countdownStartedAt !== null &&
        this.countdownEndsAt !== null
          ? {
              startsAt: this.countdownStartedAt,
              endsAt: this.countdownEndsAt,
              questionIndex: this.currentQuestionIndex,
              totalQuestions: this.totalQuestions,
            }
          : undefined,
      currentQuestion: this.getPublicQuestion(playerId),
      // Only host & spectators receive answeredIds (§7.2)
      answeredCount: this.getProgress().answeredCount,
      totalPlayers: this.getPlayerCount(),
      hasAnswered: this.hasParticipantAnswered(playerId),
      submittedChoice: (() => {
        const canonicalChoice = this.getSubmittedChoice(playerId);
        return canonicalChoice ? this.mapChoiceToDisplay(playerId, canonicalChoice) : undefined;
      })(),
      // In QUESTION_RESULT a player only receives their own result row
      lastResult:
        this.phase === "QUESTION_RESULT" && myResult
          ? this.getResultForPlayer(playerId)
          : undefined,
      leaderboard: this.getLeaderboardForParticipant(playerId),
      ended:
        this.phase === "ENDED" || this.phase === "PODIUM"
          ? this.buildGameEndedPayload()
          : undefined,
      you: p
        ? {
            playerId: p.id,
            name: p.name,
            avatarSeed: p.avatarSeed,
            score: p.score,
            streak: p.streak,
            rank: p.rank,
            previousRank: p.previousRank,
          }
        : undefined,
    };
  }

  private buildBaseSnapshot(role: "host" | "player" | "spectator"): RoomStateSnapshot {
    return {
      code: this.code,
      quizId: this.quiz.id,
      quizTitle: this.quiz.title,
      phase: this.phase,
      paused: this.paused,
      pauseReason: this.pauseReason,
      remainingMsWhenPaused: this.remainingMsWhenPaused,
      locked: this.locked,
      spectatorCount: this.getSpectatorCount(),
      settings: this.getPublicSettings(),
      role,
      players: this.getPlayerSummaries(MAX_BROADCAST_PLAYERS),
      answeredCount: this.getProgress().answeredCount,
      totalPlayers: this.getPlayerCount(),
    };
  }

  private transitionTo(nextPhase: RoomPhase): void {
    if (!canTransitionPhase(this.phase, nextPhase)) {
      throw new Error(`Illegal phase transition: ${this.phase} -> ${nextPhase}`);
    }
    this.phase = nextPhase;
  }

  private clearPhaseTimer(): void {
    if (this.phaseTimer !== undefined) {
      this.timers.clearTimeout(this.phaseTimer);
      this.phaseTimer = undefined;
    }
  }

  private clearAutoAdvanceTimer(): void {
    if (this.autoAdvanceTimer !== undefined) {
      this.timers.clearTimeout(this.autoAdvanceTimer);
      this.autoAdvanceTimer = undefined;
    }
    this.autoAdvanceAt = null;
  }

  private clearHostTimers(): void {
    if (this.hostAutoPauseTimer !== undefined) {
      this.timers.clearTimeout(this.hostAutoPauseTimer);
      this.hostAutoPauseTimer = undefined;
    }
    if (this.hostAbandonTimer !== undefined) {
      this.timers.clearTimeout(this.hostAbandonTimer);
      this.hostAbandonTimer = undefined;
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clearPhaseTimer();
    this.clearAutoAdvanceTimer();
    this.clearHostTimers();
  }
}
