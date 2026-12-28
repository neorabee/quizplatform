import { z } from "zod";

export const RoomPhaseSchema = z.enum([
  "LOBBY",
  "COUNTDOWN",
  "QUESTION_ACTIVE",
  "QUESTION_RESULT",
  "LEADERBOARD",
  "PODIUM",
  "ENDED",
]);

export type RoomPhase = z.infer<typeof RoomPhaseSchema>;

export const QuestionTypeSchema = z.enum(["mcq", "tf", "multi", "image"]);
export type QuestionTypeValue = z.infer<typeof QuestionTypeSchema>;

export const QUIZ_TYPE_VALUES = ["trivia", "exam", "speedrun", "icebreaker"] as const;
export const QuizTypeSchema = z.enum(QUIZ_TYPE_VALUES);
export type QuizType = z.infer<typeof QuizTypeSchema>;

export const QUIZ_GENRE_VALUES = [
  "general",
  "politics",
  "history",
  "geography",
  "science",
  "technology",
  "sports",
  "entertainment",
  "music",
  "food",
  "other",
] as const;
export const QuizGenreSchema = z.enum(QUIZ_GENRE_VALUES);
export type QuizGenre = z.infer<typeof QuizGenreSchema>;

export const ParticipantRoleSchema = z.enum(["player", "spectator"]);
export type ParticipantRole = z.infer<typeof ParticipantRoleSchema>;

export const RoomCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, "Room code must be 6 digits");

export const RoomSettingsSchema = z.object({
  autoAdvance: z.boolean().default(false),
  showLeaderboardEachRound: z.boolean().default(true),
  isPublic: z.boolean().default(false),
  shuffleOptions: z.boolean().default(false),
  password: z.string().max(64).optional(),
});

export type RoomSettings = z.infer<typeof RoomSettingsSchema>;

export const PublicRoomSettingsSchema = z.object({
  autoAdvance: z.boolean(),
  showLeaderboardEachRound: z.boolean(),
  isPublic: z.boolean(),
  shuffleOptions: z.boolean(),
  hasPassword: z.boolean(),
});

export type PublicRoomSettings = z.infer<typeof PublicRoomSettingsSchema>;

// ---------------------------------------------------------------------------
// Accounts & Auth
// ---------------------------------------------------------------------------

export const MIN_PASSWORD_LENGTH = 6;
export const MAX_PASSWORD_LENGTH = 72;

export const UsernameSchema = z
  .string()
  .trim()
  .min(2, "Username must be at least 2 characters")
  .max(24, "Username must be 24 characters or fewer")
  .regex(
    /^[A-Za-z0-9][A-Za-z0-9 ._-]{0,22}[A-Za-z0-9]$/,
    "Use letters, numbers, spaces, dots, dashes or underscores",
  );

export const PasswordSchema = z
  .string()
  .min(MIN_PASSWORD_LENGTH, `Password must be at least ${MIN_PASSWORD_LENGTH} characters`)
  .max(MAX_PASSWORD_LENGTH, `Password must be ${MAX_PASSWORD_LENGTH} characters or fewer`);

export const UserSchema = z.object({
  id: z.string().min(1),
  username: z.string().min(1),
  createdAt: z.string(),
  isAdmin: z.boolean().default(false),
});
export type AuthUser = z.infer<typeof UserSchema>;

export const AdminUsersResponseSchema = z.object({
  users: z.array(UserSchema),
});
export type AdminUsersResponse = z.infer<typeof AdminUsersResponseSchema>;

export const LoginRequestSchema = z.object({
  username: UsernameSchema,
  password: PasswordSchema,
  guestOwnerKey: z.string().trim().min(4).max(128).optional(),
});
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const LoginResponseSchema = z.object({
  token: z.string().min(1),
  user: UserSchema,
});
export type LoginResponse = z.infer<typeof LoginResponseSchema>;

export const MeResponseSchema = z.object({
  user: UserSchema,
});
export type MeResponse = z.infer<typeof MeResponseSchema>;

export const LogoutResponseSchema = z.object({
  ok: z.literal(true),
});
export type LogoutResponse = z.infer<typeof LogoutResponseSchema>;

// ---------------------------------------------------------------------------
// Quiz & Question REST / Creator Schemas
// ---------------------------------------------------------------------------

export const QuizQuestionInputSchema = z
  .object({
    id: z.string().optional(),
    type: QuestionTypeSchema.default("mcq"),
    text: z.string().trim().min(1, "Question text is required").max(280),
    imageUrl: z.string().trim().max(2048).nullable().optional(),
    timeLimitS: z.number().int().min(5).max(120).default(20),
    options: z.array(z.string().trim().min(1, "Option cannot be empty").max(140)).min(2).max(4),
    correct: z.array(z.number().int().min(0).max(3)).min(1),
  })
  .superRefine((val, ctx) => {
    if (val.type === "tf" && val.options.length !== 2) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "True/False questions must have exactly 2 options",
        path: ["options"],
      });
    }
    if (val.type === "image" && !val.imageUrl?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Image questions need an uploaded image",
        path: ["imageUrl"],
      });
    }
    for (const c of val.correct) {
      if (c >= val.options.length) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Correct index out of bounds for options",
          path: ["correct"],
        });
      }
    }
    if (val.type !== "multi" && val.correct.length !== 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Single-answer questions must have exactly 1 correct option",
        path: ["correct"],
      });
    }
  });

export type QuizQuestionInput = z.infer<typeof QuizQuestionInputSchema>;

export const QuizQuestionSchema = z.object({
  id: z.string(),
  position: z.number().int().min(0),
  type: QuestionTypeSchema,
  text: z.string(),
  imageUrl: z.string().nullable().optional(),
  timeLimitS: z.number().int().min(5).max(120),
  options: z.array(z.string()).min(2).max(4),
  correct: z.array(z.number().int().min(0).max(3)).min(1),
});

export type QuizQuestion = z.infer<typeof QuizQuestionSchema>;

export const QuizCreateSchema = z.object({
  ownerKey: z.string().trim().min(4).max(128),
  title: z.string().trim().min(1, "Quiz title is required").max(120),
  quizType: QuizTypeSchema.default("trivia"),
  genre: QuizGenreSchema.default("general"),
  isPublic: z.boolean().default(false),
  questions: z.array(QuizQuestionInputSchema).min(1, "Add at least one question").max(50),
});

export type QuizCreateInput = z.infer<typeof QuizCreateSchema>;

export const QuizUpdateSchema = z.object({
  title: z.string().trim().min(1, "Quiz title is required").max(120).optional(),
  quizType: QuizTypeSchema.optional(),
  genre: QuizGenreSchema.optional(),
  isPublic: z.boolean().optional(),
  questions: z
    .array(QuizQuestionInputSchema)
    .min(1, "Add at least one question")
    .max(50)
    .optional(),
});
export type QuizUpdateInput = z.infer<typeof QuizUpdateSchema>;

export const QuizSchema = z.object({
  id: z.string(),
  ownerKey: z.string(),
  title: z.string(),
  quizType: QuizTypeSchema,
  genre: QuizGenreSchema,
  isPublic: z.boolean(),
  // Defaults keep the client compatible with older backends that pre-date view/like counters.
  viewCount: z.number().int().min(0).default(0),
  likeCount: z.number().int().min(0).default(0),
  createdAt: z.string(),
  questions: z.array(QuizQuestionSchema),
});

export type Quiz = z.infer<typeof QuizSchema>;

export const PublicQuizListingSchema = z.object({
  id: z.string(),
  title: z.string(),
  quizType: QuizTypeSchema,
  genre: QuizGenreSchema,
  questionCount: z.number().int().min(0),
  previewQuestion: z.string(),
  viewCount: z.number().int().min(0).default(0),
  likeCount: z.number().int().min(0).default(0),
  liked: z.boolean().default(false),
  createdAt: z.string(),
});

export type PublicQuizListing = z.infer<typeof PublicQuizListingSchema>;

export const PublicQuizQuestionSchema = z.object({
  id: z.string(),
  position: z.number().int().min(0),
  type: QuestionTypeSchema,
  text: z.string(),
  imageUrl: z.string().nullable().optional(),
  timeLimitS: z.number().int().min(5).max(120),
  options: z.array(z.string()).min(2).max(4),
});

export const PublicQuizDetailSchema = PublicQuizListingSchema.extend({
  questions: z.array(PublicQuizQuestionSchema),
});

export type PublicQuizDetail = z.infer<typeof PublicQuizDetailSchema>;

export const PublicQuizListResponseSchema = z.object({
  quizzes: z.array(PublicQuizListingSchema),
});

export const PublicQuizFilterSchema = z.object({
  quizType: QuizTypeSchema.optional(),
  genre: QuizGenreSchema.optional(),
});

export type PublicQuizFilter = z.infer<typeof PublicQuizFilterSchema>;

export const QuizViewResponseSchema = z.object({
  viewCount: z.number().int().min(0),
});

export type QuizViewResponse = z.infer<typeof QuizViewResponseSchema>;

export const QuizLikeRequestSchema = z.object({
  liked: z.boolean(),
  ownerKey: z.string().trim().min(4).max(128).optional(),
});

export type QuizLikeRequest = z.infer<typeof QuizLikeRequestSchema>;

export const QuizLikeResponseSchema = z.object({
  liked: z.boolean(),
  likeCount: z.number().int().min(0),
});

export type QuizLikeResponse = z.infer<typeof QuizLikeResponseSchema>;

export const PublicRoomListingSchema = z.object({
  code: RoomCodeSchema,
  quizTitle: z.string(),
  phase: RoomPhaseSchema,
  playerCount: z.number().int().min(0),
  spectatorCount: z.number().int().min(0),
  locked: z.boolean(),
  hasPassword: z.boolean(),
  createdAt: z.number(),
});

export type PublicRoomListing = z.infer<typeof PublicRoomListingSchema>;

export const PublicRoomListResponseSchema = z.object({
  rooms: z.array(PublicRoomListingSchema),
});

// ---------------------------------------------------------------------------
// Client -> Server Socket Payloads (§7.2)
// ---------------------------------------------------------------------------

export const RoomCreatePayloadSchema = z.object({
  quizId: z.string().min(1),
  ownerKey: z.string().max(128).optional(),
  settings: RoomSettingsSchema.partial().optional(),
});
export type RoomCreatePayload = z.infer<typeof RoomCreatePayloadSchema>;

export const RoomCheckPayloadSchema = z.object({
  code: RoomCodeSchema,
});
export type RoomCheckPayload = z.infer<typeof RoomCheckPayloadSchema>;

export const RoomJoinPayloadSchema = z.object({
  code: RoomCodeSchema,
  name: z.string().trim().min(1).max(32),
  avatarSeed: z.string().trim().min(1).max(128),
  role: ParticipantRoleSchema.default("player"),
  password: z.string().max(64).optional(),
});
export type RoomJoinPayload = z.infer<typeof RoomJoinPayloadSchema>;

export const RoomCreateAckSchema = z.union([
  z.object({
    ok: z.literal(true),
    code: RoomCodeSchema,
    hostToken: z.string().min(1),
    role: z.literal("host"),
  }),
  z.object({
    ok: z.literal(false),
    error: z.object({ code: z.string(), message: z.string() }),
  }),
]);
export type RoomCreateAck = z.infer<typeof RoomCreateAckSchema>;

export const RoomJoinAckSchema = z.union([
  z.object({
    ok: z.literal(true),
    playerId: z.string().min(1),
    reconnectToken: z.string().min(1),
    role: ParticipantRoleSchema,
    name: z.string().min(1),
    avatarSeed: z.string().min(1),
  }),
  z.object({
    ok: z.literal(false),
    error: z.object({ code: z.string(), message: z.string() }),
  }),
]);
export type RoomJoinAck = z.infer<typeof RoomJoinAckSchema>;

export const RoomRejoinAckSchema = z.union([
  z.object({
    ok: z.literal(true),
    role: z.enum(["host", "player", "spectator"]),
  }),
  z.object({
    ok: z.literal(false),
    error: z.object({ code: z.string(), message: z.string() }),
  }),
]);
export type RoomRejoinAck = z.infer<typeof RoomRejoinAckSchema>;

export const RoomCheckResultSchema = z.object({
  exists: z.boolean(),
  locked: z.boolean().optional(),
  phase: RoomPhaseSchema.optional(),
  quizTitle: z.string().optional(),
  requiresPassword: z.boolean().optional(),
  isPublic: z.boolean().optional(),
  playerCount: z.number().int().min(0).optional(),
});
export type RoomCheckResult = z.infer<typeof RoomCheckResultSchema>;

export const PlayerKickedPayloadSchema = z.object({
  reason: z.string().default("kicked_by_host"),
});
export type PlayerKickedPayload = z.infer<typeof PlayerKickedPayloadSchema>;

export const RoomRejoinPayloadSchema = z
  .object({
    code: RoomCodeSchema,
    playerId: z.string().min(1).optional(),
    reconnectToken: z.string().min(1).optional(),
    hostToken: z.string().min(1).optional(),
  })
  .refine((data) => Boolean(data.hostToken) || Boolean(data.playerId && data.reconnectToken), {
    message: "Either hostToken or playerId + reconnectToken is required",
  });
export type RoomRejoinPayload = z.infer<typeof RoomRejoinPayloadSchema>;

export const HostRoomActionSchema = z.object({
  code: RoomCodeSchema.optional(),
});

export const HostKickPayloadSchema = z.object({
  playerId: z.string().min(1),
});
export type HostKickPayload = z.infer<typeof HostKickPayloadSchema>;

export const HostLockPayloadSchema = z.object({
  locked: z.boolean(),
});
export type HostLockPayload = z.infer<typeof HostLockPayloadSchema>;

export const HostSettingsUpdatePayloadSchema = z.object({
  autoAdvance: z.boolean().optional(),
  showLeaderboardEachRound: z.boolean().optional(),
  isPublic: z.boolean().optional(),
  shuffleOptions: z.boolean().optional(),
  password: z.string().max(64).nullable().optional(),
});
export type HostSettingsUpdatePayload = z.infer<typeof HostSettingsUpdatePayloadSchema>;

export const AnswerSubmitPayloadSchema = z.object({
  questionIndex: z.number().int().min(0),
  choice: z.array(z.number().int().min(0).max(3)).min(1).max(4),
});
export type AnswerSubmitPayload = z.infer<typeof AnswerSubmitPayloadSchema>;

export const TimePingPayloadSchema = z.object({
  t0: z.number(),
});
export type TimePingPayload = z.infer<typeof TimePingPayloadSchema>;

// ---------------------------------------------------------------------------
// Server -> Client Socket Payloads (§7.2)
// ---------------------------------------------------------------------------

/** Public question sent to clients - NEVER includes `correct` (§4.4) */
export const PublicQuestionSchema = z.object({
  index: z.number().int().min(0),
  total: z.number().int().min(1),
  text: z.string(),
  type: QuestionTypeSchema,
  options: z.array(z.string()),
  imageUrl: z.string().nullable().optional(),
  timeLimitS: z.number().int().min(5).max(120),
  startsAt: z.number(),
  endsAt: z.number(),
});
export type PublicQuestion = z.infer<typeof PublicQuestionSchema>;

export const PlayerSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  avatarSeed: z.string(),
  score: z.number().int(),
  streak: z.number().int().min(0),
  connected: z.boolean(),
  rank: z.number().int().min(1),
  previousRank: z.number().int().min(1).optional(),
});
export type PlayerSummary = z.infer<typeof PlayerSummarySchema>;

export const LobbyUpdatePayloadSchema = z.object({
  players: z.array(PlayerSummarySchema),
  totalPlayers: z.number().int().min(0).optional(),
  spectatorCount: z.number().int().min(0),
  locked: z.boolean(),
  settings: PublicRoomSettingsSchema,
});
export type LobbyUpdatePayload = z.infer<typeof LobbyUpdatePayloadSchema>;

export const GameCountdownPayloadSchema = z.object({
  startsAt: z.number(),
  endsAt: z.number(),
  questionIndex: z.number().int().min(0),
  totalQuestions: z.number().int().min(1),
});
export type GameCountdownPayload = z.infer<typeof GameCountdownPayloadSchema>;

export const QuestionShowPayloadSchema = PublicQuestionSchema;
export type QuestionShowPayload = PublicQuestion;

export const AnswerRejectReasonSchema = z.enum([
  "duplicate",
  "late",
  "invalid_phase",
  "invalid_choice",
  "spectator",
  "not_in_room",
  "server_error",
]);
export type AnswerRejectReason = z.infer<typeof AnswerRejectReasonSchema>;

export const AnswerAckPayloadSchema = z.object({
  accepted: z.boolean(),
  reason: AnswerRejectReasonSchema.optional(),
});
export type AnswerAckPayload = z.infer<typeof AnswerAckPayloadSchema>;

export const QuestionProgressPayloadSchema = z.object({
  answeredCount: z.number().int().min(0),
  totalPlayers: z.number().int().min(0),
  /** Full ID list (snapshots) or legacy payloads. */
  answeredIds: z.array(z.string()).optional(),
  /** Incremental IDs newly locked in since the previous progress update. */
  newlyAnsweredIds: z.array(z.string()).optional(),
  /** Per-option live counts, sent only to host & spectator sockets */
  liveDistribution: z.array(z.number().int().min(0)).optional(),
});
export type QuestionProgressPayload = z.infer<typeof QuestionProgressPayloadSchema>;

export const PerPlayerQuestionResultSchema = z.object({
  playerId: z.string(),
  correct: z.boolean(),
  pointsGained: z.number().int().min(0),
  streak: z.number().int().min(0),
  totalScore: z.number().int().min(0),
  responseMs: z.number().nullable(),
  choice: z.array(z.number().int()),
});
export type PerPlayerQuestionResult = z.infer<typeof PerPlayerQuestionResultSchema>;

export const QuestionResultPayloadSchema = z.object({
  questionIndex: z.number().int().min(0),
  correct: z.array(z.number().int()),
  distribution: z.array(z.number().int().min(0)),
  perPlayer: z.array(PerPlayerQuestionResultSchema).optional(),
  you: PerPlayerQuestionResultSchema.optional(),
});
export type QuestionResultPayload = z.infer<typeof QuestionResultPayloadSchema>;

export const LeaderboardUpdatePayloadSchema = z.object({
  top: z.array(PlayerSummarySchema),
  you: z
    .object({
      rank: z.number().int().min(1),
      previousRank: z.number().int().min(1).optional(),
      score: z.number().int().min(0),
      streak: z.number().int().min(0),
    })
    .optional(),
});
export type LeaderboardUpdatePayload = z.infer<typeof LeaderboardUpdatePayloadSchema>;

export const GamePausedPayloadSchema = z.object({
  pausedAt: z.number(),
  remainingMs: z.number().min(0),
  reason: z.enum(["host_paused", "host_disconnected"]).default("host_paused"),
});
export type GamePausedPayload = z.infer<typeof GamePausedPayloadSchema>;

export const GameResumedPayloadSchema = z.object({
  endsAt: z.number(),
});
export type GameResumedPayload = z.infer<typeof GameResumedPayloadSchema>;

export const PodiumEntrySchema = z.object({
  place: z.number().int().min(1).max(3),
  playerId: z.string(),
  name: z.string(),
  avatarSeed: z.string(),
  score: z.number().int().min(0),
  correctCount: z.number().int().min(0),
  totalQuestions: z.number().int().min(1),
});
export type PodiumEntry = z.infer<typeof PodiumEntrySchema>;

export const GameEndedPayloadSchema = z.object({
  podium: z.array(PodiumEntrySchema),
  leaderboard: z.array(PlayerSummarySchema),
  stats: z.object({
    totalQuestions: z.number().int().min(0),
    totalPlayers: z.number().int().min(0),
    averageAccuracy: z.number().min(0).max(1),
  }),
});
export type GameEndedPayload = z.infer<typeof GameEndedPayloadSchema>;

export const GamePodiumPayloadSchema = GameEndedPayloadSchema;
export type GamePodiumPayload = GameEndedPayload;

export const ErrorPayloadSchema = z.object({
  code: z.string(),
  message: z.string(),
});
export type ErrorPayload = z.infer<typeof ErrorPayloadSchema>;

export const TimePongPayloadSchema = z.object({
  t0: z.number(),
  serverNow: z.number(),
});
export type TimePongPayload = z.infer<typeof TimePongPayloadSchema>;

export const RoomStateSnapshotSchema = z.object({
  code: RoomCodeSchema,
  quizId: z.string(),
  quizTitle: z.string(),
  phase: RoomPhaseSchema,
  paused: z.boolean(),
  pauseReason: z.enum(["host_paused", "host_disconnected"]).optional(),
  remainingMsWhenPaused: z.number().min(0).optional(),
  locked: z.boolean(),
  spectatorCount: z.number().int().min(0),
  settings: PublicRoomSettingsSchema,
  role: z.enum(["host", "player", "spectator"]),
  players: z.array(PlayerSummarySchema),
  countdown: GameCountdownPayloadSchema.optional(),
  currentQuestion: PublicQuestionSchema.optional(),
  answeredCount: z.number().int().min(0),
  totalPlayers: z.number().int().min(0),
  answeredIds: z.array(z.string()).optional(),
  liveDistribution: z.array(z.number().int().min(0)).optional(),
  hasAnswered: z.boolean().optional(),
  submittedChoice: z.array(z.number().int()).optional(),
  lastResult: QuestionResultPayloadSchema.optional(),
  leaderboard: LeaderboardUpdatePayloadSchema.optional(),
  ended: GameEndedPayloadSchema.optional(),
  you: z
    .object({
      playerId: z.string(),
      name: z.string(),
      avatarSeed: z.string(),
      score: z.number().int(),
      streak: z.number().int(),
      rank: z.number().int().min(1),
      previousRank: z.number().int().min(1).optional(),
    })
    .optional(),
});
export type RoomStateSnapshot = z.infer<typeof RoomStateSnapshotSchema>;

// ---------------------------------------------------------------------------
// History & Analytics (Phase 11)
// ---------------------------------------------------------------------------

export const HistoryGameSummarySchema = z.object({
  id: z.string(),
  quizId: z.string(),
  quizTitle: z.string(),
  code: RoomCodeSchema,
  startedAt: z.number(),
  endedAt: z.number(),
  playerCount: z.number().int().min(0),
  totalQuestions: z.number().int().min(0),
  winnerName: z.string().nullable(),
  winningScore: z.number().int().nullable(),
  averageAccuracy: z.number().min(0).max(1),
  averageResponseMs: z.number().min(0).nullable(),
});
export type HistoryGameSummary = z.infer<typeof HistoryGameSummarySchema>;

export const HistoryGameListResponseSchema = z.object({
  games: z.array(HistoryGameSummarySchema),
});
export type HistoryGameListResponse = z.infer<typeof HistoryGameListResponseSchema>;

export const HistoryPlayerStatsSchema = z.object({
  playerId: z.string(),
  name: z.string(),
  avatarSeed: z.string(),
  rank: z.number().int().min(1),
  score: z.number().int().min(0),
  correctCount: z.number().int().min(0),
  totalQuestions: z.number().int().min(0),
  accuracy: z.number().min(0).max(1),
  averageResponseMs: z.number().min(0).nullable(),
  answeredCount: z.number().int().min(0),
});
export type HistoryPlayerStats = z.infer<typeof HistoryPlayerStatsSchema>;

export const HardestQuestionStatSchema = z.object({
  questionIdx: z.number().int().min(0),
  prompt: z.string(),
  correctCount: z.number().int().min(0),
  totalPlayers: z.number().int().min(0),
  accuracy: z.number().min(0).max(1),
  averageResponseMs: z.number().min(0).nullable(),
});
export type HardestQuestionStat = z.infer<typeof HardestQuestionStatSchema>;

export const HistoryGameAnalyticsSchema = z.object({
  game: HistoryGameSummarySchema,
  players: z.array(HistoryPlayerStatsSchema),
  hardestQuestions: z.array(HardestQuestionStatSchema),
});
export type HistoryGameAnalytics = z.infer<typeof HistoryGameAnalyticsSchema>;

export const PlayerHistoryResponseSchema = z.object({
  game: HistoryGameSummarySchema,
  player: HistoryPlayerStatsSchema,
  hardestQuestions: z.array(HardestQuestionStatSchema).optional(),
});
export type PlayerHistoryResponse = z.infer<typeof PlayerHistoryResponseSchema>;
