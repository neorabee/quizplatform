import { randomInt, randomUUID } from "node:crypto";
import type { Server as HttpServer } from "node:http";
import bcrypt from "bcryptjs";
import { Server as SocketIOServer } from "socket.io";
import {
  AnswerSubmitPayloadSchema,
  HostKickPayloadSchema,
  HostLockPayloadSchema,
  HostRoomActionSchema,
  HostSettingsUpdatePayloadSchema,
  RoomCheckPayloadSchema,
  RoomCreatePayloadSchema,
  RoomJoinPayloadSchema,
  RoomRejoinPayloadSchema,
  SOCKET_EVENTS,
  TimePingPayloadSchema,
  generateUniqueRoomCode,
  type AnswerAckPayload,
  type ErrorPayload,
  type RoomCheckResult,
  type RoomCreateAck,
  type RoomJoinAck,
  type RoomRejoinAck,
} from "@quizblast/shared";
import { Room } from "./game/Room.js";
import { systemClockAndTimers } from "./game/timers.js";
import type { QuizStore } from "./store/QuizStore.js";
import type { RoomStore } from "./store/RoomStore.js";
import type { HistoryStore } from "./store/HistoryStore.js";
import type { RoomOwnerLock } from "./store/RoomOwnerLock.js";

export interface SocketServerDeps {
  quizStore: QuizStore;
  roomStore: RoomStore;
  historyStore: HistoryStore;
  ownerLock?: RoomOwnerLock;
}

interface SocketSessionData {
  roomCode?: string;
  role?: "host" | "player" | "spectator";
  playerId?: string;
}

class SocketRateLimiter {
  private tokens: number;
  private lastRefill: number;
  private readonly capacity: number;
  private readonly refillPerSecond: number;

  constructor(capacity = 60, refillPerSecond = 30) {
    this.capacity = capacity;
    this.refillPerSecond = refillPerSecond;
    this.tokens = capacity;
    this.lastRefill = Date.now();
  }

  allow(now = Date.now()): boolean {
    const elapsedSec = Math.max(0, (now - this.lastRefill) / 1000);
    this.tokens = Math.min(this.capacity, this.tokens + elapsedSec * this.refillPerSecond);
    this.lastRefill = now;
    if (this.tokens < 1) {
      return false;
    }
    this.tokens -= 1;
    return true;
  }
}

const hostRoom = (code: string) => `${code}:host`;
const spectatorsRoom = (code: string) => `${code}:spectators`;
const playersRoom = (code: string) => `${code}:players`;
const playerRoom = (code: string, playerId: string) => `${code}:player:${playerId}`;

function attachRoomBroadcaster(
  io: SocketIOServer,
  room: Room,
  historyStore: HistoryStore,
  persistedRooms: WeakSet<Room>,
  roomStore: RoomStore,
): void {
  const code = room.code;
  const persistRoom = () => {
    void roomStore.set(code, room).catch(() => undefined);
  };

  room.setEventListener((event) => {
    switch (event.type) {
      case "lobby:update": {
        io.to(code).emit(SOCKET_EVENTS.LOBBY_UPDATE, event.payload);
        break;
      }
      case "game:countdown": {
        io.to(code).emit(SOCKET_EVENTS.GAME_COUNTDOWN, event.payload);
        break;
      }
      case "question:show": {
        // PublicQuestion schema strips `correct` (§4.4)
        io.to(code).emit(SOCKET_EVENTS.QUESTION_SHOW, event.payload);
        break;
      }
      case "question:progress": {
        const payload = event.payload;
        // Host & spectators see IDs + live distribution; players get counts only (§7.2)
        io.to([hostRoom(code), spectatorsRoom(code)]).emit(SOCKET_EVENTS.QUESTION_PROGRESS, {
          answeredCount: payload.answeredCount,
          totalPlayers: payload.totalPlayers,
          answeredIds: payload.answeredIds ?? [],
          liveDistribution: payload.liveDistribution ?? [],
        });
        io.to(playersRoom(code)).emit(SOCKET_EVENTS.QUESTION_PROGRESS, {
          answeredCount: payload.answeredCount,
          totalPlayers: payload.totalPlayers,
        });
        break;
      }
      case "question:result": {
        const payload = event.payload;
        io.to([hostRoom(code), spectatorsRoom(code)]).emit(
          SOCKET_EVENTS.QUESTION_RESULT,
          payload.host,
        );
        for (const participant of room.getParticipants()) {
          if (participant.role !== "player") continue;
          const you = payload.perPlayer.get(participant.id);
          io.to(playerRoom(code, participant.id)).emit(SOCKET_EVENTS.QUESTION_RESULT, {
            questionIndex: payload.host.questionIndex,
            correct: payload.host.correct,
            distribution: payload.host.distribution,
            ...(you ? { you } : {}),
          });
        }
        break;
      }
      case "leaderboard:update": {
        broadcastLeaderboard(io, room);
        break;
      }
      case "game:paused": {
        io.to(code).emit(SOCKET_EVENTS.GAME_PAUSED, event.payload);
        break;
      }
      case "game:resumed": {
        io.to(code).emit(SOCKET_EVENTS.GAME_RESUMED, event.payload);
        break;
      }
      case "game:podium": {
        io.to(code).emit(SOCKET_EVENTS.GAME_PODIUM, event.payload);
        break;
      }
      case "game:ended": {
        io.to(code).emit(SOCKET_EVENTS.GAME_ENDED, event.payload);
        if (room.gameStartedAt !== null && !persistedRooms.has(room)) {
          persistedRooms.add(room);
          void historyStore.saveGame(room.buildPersistableGame()).catch(() => undefined);
        }
        break;
      }
      case "player:kicked": {
        const payload = event.payload;
        const targets = [payload.socketId ?? undefined, playerRoom(code, payload.playerId)].filter(
          (target): target is string => Boolean(target),
        );
        if (targets.length > 0) {
          io.to(targets).emit(SOCKET_EVENTS.PLAYER_KICKED, { reason: "kicked_by_host" });
        }
        break;
      }
      case "room:ended_disposed": {
        // game:ended was emitted before disposal
        break;
      }
    }
    persistRoom();
  });
}

function broadcastLeaderboard(io: SocketIOServer, room: Room): void {
  const code = room.code;
  io.to([hostRoom(code), spectatorsRoom(code)]).emit(
    SOCKET_EVENTS.LEADERBOARD_UPDATE,
    room.getLeaderboardForParticipant(),
  );
  for (const participant of room.getParticipants()) {
    if (participant.role !== "player") continue;
    io.to(playerRoom(code, participant.id)).emit(
      SOCKET_EVENTS.LEADERBOARD_UPDATE,
      room.getLeaderboardForParticipant(participant.id),
    );
  }
}

export function attachSocketServer(
  httpServer: HttpServer,
  checkOrigin: (origin: string | undefined) => boolean,
  deps: SocketServerDeps,
): SocketIOServer {
  const { quizStore, roomStore, historyStore } = deps;
  const persistedRooms = new WeakSet<Room>();

  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: (origin, callback) => {
        callback(null, checkOrigin(origin));
      },
      methods: ["GET", "POST"],
    },
  });

  const broadcastRooms = new WeakSet<Room>();
  const heartbeatStops = new Map<string, () => void>();

  const ensureBroadcaster = (room: Room): void => {
    if (broadcastRooms.has(room)) return;
    broadcastRooms.add(room);
    attachRoomBroadcaster(io, room, historyStore, persistedRooms, roomStore);
  };

  const loadRoom = async (code: string): Promise<Room | undefined> => {
    const room = await roomStore.get(code);
    if (room) ensureBroadcaster(room);
    return room;
  };

  async function allocateUniqueCode(): Promise<string> {
    for (let attempt = 0; attempt < 100; attempt++) {
      const code = generateUniqueRoomCode(
        () => false,
        (min, max) => randomInt(min, max),
      );
      if (!(await roomStore.has(code))) {
        return code;
      }
    }
    throw new Error("Unable to allocate unique room code");
  }

  io.on("connection", (socket) => {
    socket.data = {} satisfies SocketSessionData;
    const limiter = new SocketRateLimiter();

    const ensureRateLimit = (): boolean => {
      if (!limiter.allow()) {
        const payload: ErrorPayload = {
          code: "rate_limited",
          message: "Whoa there! Slow down a sec.",
        };
        socket.emit(SOCKET_EVENTS.ERROR, payload);
        return false;
      }
      return true;
    };

    const sendError = (code: string, message: string): void => {
      const payload: ErrorPayload = { code, message };
      socket.emit(SOCKET_EVENTS.ERROR, payload);
    };

    const getSession = (): SocketSessionData => socket.data as SocketSessionData;

    const resolveHostRoom = async (
      rawPayload: unknown,
    ): Promise<{ room: Room } | { error: string; message: string }> => {
      const parsed = HostRoomActionSchema.safeParse(rawPayload ?? {});
      if (!parsed.success) {
        return { error: "invalid_payload", message: "Invalid host action payload" };
      }
      const session = getSession();
      if (session.role !== "host" || !session.roomCode) {
        return { error: "unauthorized", message: "Only the room host can do that." };
      }
      if (parsed.data.code && parsed.data.code !== session.roomCode) {
        return { error: "unauthorized", message: "That host token doesn't match this room." };
      }
      const room = await loadRoom(session.roomCode);
      if (!room) {
        return { error: "room_not_found", message: "That room vanished into thin air." };
      }
      return { room };
    };

    // -----------------------------------------------------------------------
    // Clock sync (§7.3)
    // -----------------------------------------------------------------------
    socket.on(SOCKET_EVENTS.TIME_PING, (raw: unknown) => {
      const parsed = TimePingPayloadSchema.safeParse(raw);
      if (!parsed.success) return;
      socket.emit(SOCKET_EVENTS.TIME_PONG, {
        t0: parsed.data.t0,
        serverNow: Date.now(),
      });
    });

    // -----------------------------------------------------------------------
    // Room create / check / join / rejoin
    // -----------------------------------------------------------------------
    socket.on(
      SOCKET_EVENTS.ROOM_CREATE,
      async (raw: unknown, ack?: (res: RoomCreateAck) => void) => {
        if (!ensureRateLimit()) return;
        const parsed = RoomCreatePayloadSchema.safeParse(raw);
        if (!parsed.success) {
          const res: RoomCreateAck = {
            ok: false,
            error: { code: "invalid_payload", message: "Invalid room settings." },
          };
          sendError(res.error.code, res.error.message);
          ack?.(res);
          return;
        }

        const quiz = await quizStore.get(parsed.data.quizId);
        if (!quiz) {
          const error = { code: "quiz_not_found", message: "That quiz doesn't exist." };
          sendError(error.code, error.message);
          ack?.({ ok: false, error });
          return;
        }

        const code = await allocateUniqueCode();
        const hostToken = `host_${randomUUID()}`;
        const { password: plainPassword, ...safeSettings } = parsed.data.settings ?? {};
        let passwordHash: string | undefined;
        if (typeof plainPassword === "string" && plainPassword.trim().length > 0) {
          passwordHash = await bcrypt.hash(plainPassword.trim(), 10);
        }
        const room = new Room({
          code,
          quiz,
          hostToken,
          timers: systemClockAndTimers,
          settings: safeSettings,
          passwordHash,
        });
        room.handleHostConnect(socket.id);
        await roomStore.set(code, room);
        ensureBroadcaster(room);

        if (deps.ownerLock) {
          const acquired = await deps.ownerLock.acquire(code);
          if (acquired) {
            const stop = deps.ownerLock.startHeartbeat(code, () => {
              heartbeatStops.delete(code);
            });
            heartbeatStops.set(code, stop);
          }
        }

        await socket.join([code, hostRoom(code)]);
        socket.data = {
          roomCode: code,
          role: "host",
        } satisfies SocketSessionData;

        const res: RoomCreateAck = { ok: true, code, hostToken, role: "host" };
        ack?.(res);
        socket.emit(SOCKET_EVENTS.ROOM_STATE, room.getSnapshotForHost());
        socket.emit(SOCKET_EVENTS.LOBBY_UPDATE, room.getLobbyUpdate());
      },
    );

    socket.on(
      SOCKET_EVENTS.ROOM_CHECK,
      async (raw: unknown, ack?: (res: RoomCheckResult) => void) => {
        if (!ensureRateLimit()) return;
        const parsed = RoomCheckPayloadSchema.safeParse(raw);
        if (!parsed.success) {
          ack?.({ exists: false });
          return;
        }
        const room = await loadRoom(parsed.data.code);
        if (!room) {
          ack?.({ exists: false });
          return;
        }
        const publicSettings = room.getPublicSettings();
        ack?.({
          exists: true,
          locked: room.locked,
          phase: room.phase,
          quizTitle: room.quiz.title,
          requiresPassword: publicSettings.hasPassword,
          isPublic: publicSettings.isPublic,
          playerCount: room.getPlayerCount(),
        });
      },
    );

    socket.on(SOCKET_EVENTS.ROOM_JOIN, async (raw: unknown, ack?: (res: RoomJoinAck) => void) => {
      if (!ensureRateLimit()) return;
      const parsed = RoomJoinPayloadSchema.safeParse(raw);
      if (!parsed.success) {
        const error = {
          code: "invalid_payload",
          message: parsed.error.issues[0]?.message ?? "Check your name and code.",
        };
        sendError(error.code, error.message);
        ack?.({ ok: false, error });
        return;
      }

      const { code, name, avatarSeed, role, password } = parsed.data;
      const room = await loadRoom(code);
      if (!room) {
        const error = { code: "room_not_found", message: "That code's not live. Double-check it?" };
        sendError(error.code, error.message);
        ack?.({ ok: false, error });
        return;
      }

      if (room.hasPassword()) {
        const ok = await room.verifyPassword(password);
        if (!ok) {
          const error = password
            ? { code: "invalid_password", message: "Wrong room password. Give it another crack." }
            : { code: "password_required", message: "This room needs a password to enter." };
          sendError(error.code, error.message);
          ack?.({ ok: false, error });
          return;
        }
      }

      const added = room.addParticipant({
        name,
        avatarSeed,
        role,
        socketId: socket.id,
      });
      if (!added.ok) {
        const error = { code: added.code, message: added.message };
        sendError(error.code, error.message);
        ack?.({ ok: false, error });
        return;
      }

      if (added.participant.role === "spectator") {
        await socket.join([code, spectatorsRoom(code)]);
      } else {
        await socket.join([code, playersRoom(code), playerRoom(code, added.participant.id)]);
      }
      socket.data = {
        roomCode: code,
        role: added.participant.role,
        playerId: added.participant.id,
      } satisfies SocketSessionData;

      await roomStore.set(code, room);

      const res: RoomJoinAck = {
        ok: true,
        playerId: added.participant.id,
        reconnectToken: added.reconnectToken,
        role: added.participant.role,
        name: added.participant.name,
        avatarSeed: added.participant.avatarSeed,
      };
      ack?.(res);

      const snapshot =
        added.participant.role === "spectator"
          ? room.getSnapshotForSpectator()
          : room.getSnapshotForPlayer(added.participant.id);
      socket.emit(SOCKET_EVENTS.ROOM_STATE, snapshot);
      io.to(code).emit(SOCKET_EVENTS.LOBBY_UPDATE, room.getLobbyUpdate());
    });

    socket.on(
      SOCKET_EVENTS.ROOM_REJOIN,
      async (raw: unknown, ack?: (res: RoomRejoinAck) => void) => {
        if (!ensureRateLimit()) return;
        const parsed = RoomRejoinPayloadSchema.safeParse(raw);
        if (!parsed.success) {
          const error = { code: "invalid_payload", message: "Invalid rejoin credentials." };
          sendError(error.code, error.message);
          ack?.({ ok: false, error });
          return;
        }

        const { code, playerId, reconnectToken, hostToken } = parsed.data;
        const room = await loadRoom(code);
        if (!room) {
          const error = { code: "room_not_found", message: "That room's no longer live." };
          sendError(error.code, error.message);
          ack?.({ ok: false, error });
          return;
        }

        if (hostToken) {
          if (hostToken !== room.hostToken) {
            const error = { code: "invalid_token", message: "Host session expired." };
            sendError(error.code, error.message);
            ack?.({ ok: false, error });
            return;
          }
          room.rejoinHost(socket.id);
          await socket.join([code, hostRoom(code)]);
          socket.data = { roomCode: code, role: "host" } satisfies SocketSessionData;
          await roomStore.set(code, room);
          ack?.({ ok: true, role: "host" });
          socket.emit(SOCKET_EVENTS.ROOM_STATE, room.getSnapshotForHost());
          if (room.phase === "LOBBY") {
            io.to(code).emit(SOCKET_EVENTS.LOBBY_UPDATE, room.getLobbyUpdate());
          }
          return;
        }

        if (!playerId || !reconnectToken) {
          const error = { code: "invalid_payload", message: "Missing reconnect credentials." };
          sendError(error.code, error.message);
          ack?.({ ok: false, error });
          return;
        }

        const rejoined = room.rejoinParticipant(playerId, reconnectToken, socket.id);
        if (!rejoined.ok) {
          const error = { code: "invalid_token", message: rejoined.message };
          sendError(error.code, error.message);
          ack?.({ ok: false, error });
          return;
        }

        if (rejoined.participant.role === "spectator") {
          await socket.join([code, spectatorsRoom(code)]);
        } else {
          await socket.join([code, playersRoom(code), playerRoom(code, rejoined.participant.id)]);
        }
        socket.data = {
          roomCode: code,
          role: rejoined.participant.role,
          playerId: rejoined.participant.id,
        } satisfies SocketSessionData;

        await roomStore.set(code, room);
        ack?.({ ok: true, role: rejoined.participant.role });
        const snapshot =
          rejoined.participant.role === "spectator"
            ? room.getSnapshotForSpectator()
            : room.getSnapshotForPlayer(rejoined.participant.id);
        socket.emit(SOCKET_EVENTS.ROOM_STATE, snapshot);
        if (room.phase === "LOBBY") {
          io.to(code).emit(SOCKET_EVENTS.LOBBY_UPDATE, room.getLobbyUpdate());
        }
      },
    );

    // -----------------------------------------------------------------------
    // Host controls
    // -----------------------------------------------------------------------
    const registerHostAction = (
      event:
        | typeof SOCKET_EVENTS.HOST_START
        | typeof SOCKET_EVENTS.HOST_NEXT
        | typeof SOCKET_EVENTS.HOST_SKIP
        | typeof SOCKET_EVENTS.HOST_PAUSE
        | typeof SOCKET_EVENTS.HOST_RESUME
        | typeof SOCKET_EVENTS.HOST_END,
      handler: (room: Room) => boolean,
    ) => {
      socket.on(event, async (raw: unknown) => {
        if (!ensureRateLimit()) return;
        const resolved = await resolveHostRoom(raw);
        if ("error" in resolved) {
          sendError(resolved.error, resolved.message);
          return;
        }
        const ok = handler(resolved.room);
        await roomStore.set(resolved.room.code, resolved.room);
        if (!ok) {
          sendError("invalid_action", "That move isn't allowed right now.");
        }
      });
    };

    registerHostAction(SOCKET_EVENTS.HOST_START, (room) => room.start());
    registerHostAction(SOCKET_EVENTS.HOST_NEXT, (room) => room.next());
    registerHostAction(SOCKET_EVENTS.HOST_SKIP, (room) => room.skip());
    registerHostAction(SOCKET_EVENTS.HOST_PAUSE, (room) => room.pause("host_paused"));
    registerHostAction(SOCKET_EVENTS.HOST_RESUME, (room) => room.resume());
    registerHostAction(SOCKET_EVENTS.HOST_END, (room) => {
      room.end();
      return true;
    });

    socket.on(SOCKET_EVENTS.HOST_KICK, async (raw: unknown) => {
      if (!ensureRateLimit()) return;
      const session = getSession();
      if (session.role !== "host" || !session.roomCode) {
        sendError("unauthorized", "Only the room host can do that.");
        return;
      }
      const parsed = HostKickPayloadSchema.safeParse(raw);
      if (!parsed.success) {
        sendError("invalid_payload", "Invalid kick payload.");
        return;
      }
      const room = await loadRoom(session.roomCode);
      if (!room) return;
      const kicked = room.kick(parsed.data.playerId);
      await roomStore.set(room.code, room);
      if (!kicked) {
        sendError("player_not_found", "That player isn't in this room.");
      }
    });

    socket.on(SOCKET_EVENTS.HOST_LOCK, async (raw: unknown) => {
      if (!ensureRateLimit()) return;
      const session = getSession();
      if (session.role !== "host" || !session.roomCode) {
        sendError("unauthorized", "Only the room host can do that.");
        return;
      }
      const parsed = HostLockPayloadSchema.safeParse(raw);
      if (!parsed.success) {
        sendError("invalid_payload", "Invalid lock payload.");
        return;
      }
      const room = await loadRoom(session.roomCode);
      if (!room) return;
      room.setLocked(parsed.data.locked);
      await roomStore.set(room.code, room);
    });

    socket.on(SOCKET_EVENTS.HOST_SETTINGS, async (raw: unknown) => {
      if (!ensureRateLimit()) return;
      const session = getSession();
      if (session.role !== "host" || !session.roomCode) {
        sendError("unauthorized", "Only the room host can do that.");
        return;
      }
      const parsed = HostSettingsUpdatePayloadSchema.safeParse(raw);
      if (!parsed.success) {
        sendError("invalid_payload", "Invalid settings payload.");
        return;
      }
      const room = await loadRoom(session.roomCode);
      if (!room) return;

      const { password, ...rest } = parsed.data;
      if (password !== undefined) {
        if (password === null || password.trim().length === 0) {
          room.setPasswordHash(undefined);
        } else {
          const hash = await bcrypt.hash(password.trim(), 10);
          room.setPasswordHash(hash);
        }
      }
      const patch: {
        autoAdvance?: boolean;
        showLeaderboardEachRound?: boolean;
        isPublic?: boolean;
      } = {};
      if (typeof rest.autoAdvance === "boolean") patch.autoAdvance = rest.autoAdvance;
      if (typeof rest.showLeaderboardEachRound === "boolean") {
        patch.showLeaderboardEachRound = rest.showLeaderboardEachRound;
      }
      if (typeof rest.isPublic === "boolean") patch.isPublic = rest.isPublic;
      if (Object.keys(patch).length > 0) {
        room.updateSettings(patch);
      }
      await roomStore.set(room.code, room);
    });

    // -----------------------------------------------------------------------
    // Answer submission
    // -----------------------------------------------------------------------
    socket.on(SOCKET_EVENTS.ANSWER_SUBMIT, async (raw: unknown) => {
      if (!ensureRateLimit()) return;
      const session = getSession();
      const reject = (reason: AnswerAckPayload["reason"]) => {
        const payload: AnswerAckPayload = { accepted: false, reason };
        socket.emit(SOCKET_EVENTS.ANSWER_ACK, payload);
      };

      if (!session.roomCode || !session.playerId) {
        reject("not_in_room");
        return;
      }
      if (session.role === "spectator") {
        reject("spectator");
        return;
      }

      const parsed = AnswerSubmitPayloadSchema.safeParse(raw);
      if (!parsed.success) {
        reject("invalid_choice");
        return;
      }

      const room = await loadRoom(session.roomCode);
      if (!room) {
        reject("not_in_room");
        return;
      }

      const ack = room.submitAnswer(session.playerId, parsed.data);
      await roomStore.set(room.code, room);
      socket.emit(SOCKET_EVENTS.ANSWER_ACK, ack);
    });

    // -----------------------------------------------------------------------
    // Disconnect handling (§7.6)
    // -----------------------------------------------------------------------
    socket.on("disconnect", async () => {
      const session = getSession();
      if (!session.roomCode) return;

      const room = await loadRoom(session.roomCode);
      if (!room) return;

      if (session.role === "host") {
        room.handleHostDisconnect(socket.id);
      } else {
        const left = room.handleSocketDisconnect(socket.id);
        if (left && room.phase === "LOBBY") {
          io.to(room.code).emit(SOCKET_EVENTS.LOBBY_UPDATE, room.getLobbyUpdate());
        }
      }
      await roomStore.set(room.code, room);
    });
  });

  return io;
}
