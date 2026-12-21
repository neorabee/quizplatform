import { systemClockAndTimers, type ClockAndTimers } from "../game/timers.js";
import { Room, type RoomEventListener, type SerializedRoomState } from "../game/Room.js";
import type { PublicRoomListing, RoomStore } from "./RoomStore.js";
import type { RedisLike } from "./redisClient.js";

export interface RedisStoreOptions {
  /** Key prefix, default "quizblast:" so rooms live at "quizblast:room:<code>" */
  prefix?: string;
  /** TTL applied to each serialized room key (default 24h) */
  ttlSeconds?: number;
  /** Injected timers used when rehydrating rooms on another instance */
  timers?: ClockAndTimers;
  /** Optional listener factory so rehydrated rooms keep broadcasting */
  listenerFactory?: (room: Room) => RoomEventListener | undefined;
  endedTtlMs?: number;
  idleEmptyTtlMs?: number;
}

interface StoredRoomEnvelope {
  version: 1;
  savedAt: number;
  state: SerializedRoomState;
}

const DEFAULT_TTL_SECONDS = 24 * 60 * 60;

export class RedisStore implements RoomStore {
  private readonly redis: RedisLike;
  private readonly prefix: string;
  private readonly ttlSeconds: number;
  private readonly timers: ClockAndTimers;
  private readonly listenerFactory: ((room: Room) => RoomEventListener | undefined) | undefined;
  private readonly endedTtlMs: number;
  private readonly idleEmptyTtlMs: number;
  /** Local authoritative instances for rooms owned/handled by this process */
  private readonly cache = new Map<string, Room>();
  /** Raw JSON last written/loaded per cached room, for freshness checks */
  private readonly cacheRaw = new Map<string, string>();

  constructor(redis: RedisLike, options: RedisStoreOptions = {}) {
    this.redis = redis;
    this.prefix = options.prefix ?? "quizblast:";
    this.ttlSeconds = options.ttlSeconds ?? DEFAULT_TTL_SECONDS;
    this.timers = options.timers ?? systemClockAndTimers;
    this.listenerFactory = options.listenerFactory;
    this.endedTtlMs = options.endedTtlMs ?? 15 * 60 * 1000;
    this.idleEmptyTtlMs = options.idleEmptyTtlMs ?? 30 * 60 * 1000;
  }

  roomKey(code: string): string {
    return `${this.prefix}room:${code}`;
  }

  ownerKey(code: string): string {
    return `${this.prefix}room:${code}:owner`;
  }

  private serialize(room: Room): string {
    const envelope: StoredRoomEnvelope = {
      version: 1,
      savedAt: this.timers.now(),
      state: room.exportSerializableState(),
    };
    return JSON.stringify(envelope);
  }

  private parseEnvelope(raw: string | null): StoredRoomEnvelope | null {
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as Partial<StoredRoomEnvelope>;
      if (parsed.version !== 1 || !parsed.state || typeof parsed.state !== "object") {
        return null;
      }
      return parsed as StoredRoomEnvelope;
    } catch {
      return null;
    }
  }

  private hydrate(state: SerializedRoomState): Room {
    const room = Room.fromSerializableState(state, this.timers);
    if (this.listenerFactory) {
      room.setEventListener(this.listenerFactory(room));
    }
    return room;
  }

  async get(code: string): Promise<Room | undefined> {
    const raw = await this.redis.get(this.roomKey(code));
    if (!raw) {
      this.cache.delete(code);
      this.cacheRaw.delete(code);
      return undefined;
    }
    const cached = this.cache.get(code);
    if (cached && this.cacheRaw.get(code) === raw) {
      return cached;
    }
    const envelope = this.parseEnvelope(raw);
    if (!envelope) {
      this.cache.delete(code);
      this.cacheRaw.delete(code);
      return undefined;
    }
    const room = this.hydrate(envelope.state);
    this.cache.set(code, room);
    this.cacheRaw.set(code, raw);
    return room;
  }

  async has(code: string): Promise<boolean> {
    if (this.cache.has(code)) return true;
    return (await this.redis.get(this.roomKey(code))) !== null;
  }

  async set(code: string, room: Room): Promise<void> {
    const raw = this.serialize(room);
    this.cache.set(code, room);
    this.cacheRaw.set(code, raw);
    await this.redis.set(this.roomKey(code), raw, "EX", this.ttlSeconds);
  }

  async delete(code: string): Promise<boolean> {
    const hadCached = this.cache.delete(code);
    this.cacheRaw.delete(code);
    const removed = await this.redis.del(this.roomKey(code), this.ownerKey(code));
    return hadCached || removed > 0;
  }

  /**
   * Reads every room key straight from Redis so listings/GC reflect changes
   * made by other instances even if this process holds an older cached copy.
   */
  private async readRoomsFromRedis(): Promise<Room[]> {
    const keys = await this.redis.keys(`${this.prefix}room:*`);
    const roomKeys = keys.filter((key) => !key.endsWith(":owner"));
    const rooms: Room[] = [];

    for (const key of roomKeys) {
      const raw = await this.redis.get(key);
      const envelope = this.parseEnvelope(raw);
      if (!envelope) continue;
      rooms.push(this.hydrate(envelope.state));
    }

    return rooms;
  }

  async values(): Promise<Room[]> {
    return this.readRoomsFromRedis();
  }

  async listPublicRooms(): Promise<PublicRoomListing[]> {
    const rooms = await this.readRoomsFromRedis();
    const items: PublicRoomListing[] = [];
    for (const room of rooms) {
      const settings = room.getPublicSettings();
      if (!settings.isPublic) continue;
      if (room.phase === "ENDED" || room.phase === "PODIUM") continue;
      items.push({
        code: room.code,
        quizTitle: room.quiz.title,
        phase: room.phase,
        playerCount: room.getPlayerCount(),
        spectatorCount: room.getSpectatorCount(),
        locked: room.locked,
        hasPassword: settings.hasPassword,
        createdAt: room.createdAt,
      });
    }
    return items.sort((a, b) => b.createdAt - a.createdAt);
  }

  async gc(nowMs = this.timers.now()): Promise<string[]> {
    const keys = await this.redis.keys(`${this.prefix}room:*`);
    const roomKeys = keys.filter((key) => !key.endsWith(":owner"));
    const removed: string[] = [];

    for (const key of roomKeys) {
      const code = key.slice(`${this.prefix}room:`.length);
      const envelope = this.parseEnvelope(await this.redis.get(key));
      const state = envelope?.state;
      if (!state) continue;

      const isEndedExpired =
        state.phase === "ENDED" &&
        state.endedAt !== null &&
        nowMs - state.endedAt >= this.endedTtlMs;

      const connectedCount = state.participants.filter((p) => p.connected).length;
      const isEmptyIdleExpired =
        !state.hostConnected &&
        connectedCount === 0 &&
        nowMs - state.lastActivityAt >= this.idleEmptyTtlMs;

      if (isEndedExpired || isEmptyIdleExpired) {
        const cached = this.cache.get(code);
        if (cached) cached.dispose();
        this.cache.delete(code);
        this.cacheRaw.delete(code);
        await this.redis.del(key, this.ownerKey(code));
        removed.push(code);
      }
    }

    return removed;
  }
}
