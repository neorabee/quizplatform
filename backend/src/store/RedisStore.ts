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
  /** Called when a room is deleted or collected so owner locks/heartbeats can stop. */
  onRoomRemoved?: (code: string) => void;
}

interface StoredRoomEnvelope {
  version: 1;
  savedAt: number;
  state: SerializedRoomState;
}

const DEFAULT_TTL_SECONDS = 24 * 60 * 60;
const SCAN_COUNT = 100;

export class RedisStore implements RoomStore {
  private readonly redis: RedisLike;
  private readonly prefix: string;
  private readonly ttlSeconds: number;
  private readonly timers: ClockAndTimers;
  private readonly listenerFactory: ((room: Room) => RoomEventListener | undefined) | undefined;
  private readonly endedTtlMs: number;
  private readonly idleEmptyTtlMs: number;
  private readonly onRoomRemoved: ((code: string) => void) | undefined;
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
    this.onRoomRemoved = options.onRoomRemoved;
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

  private hydrate(state: SerializedRoomState, restoreTimers: boolean): Room {
    const room = Room.fromSerializableState(state, this.timers, undefined, { restoreTimers });
    if (restoreTimers && this.listenerFactory) {
      room.setEventListener(this.listenerFactory(room));
    }
    return room;
  }

  private disposeCached(code: string): void {
    const cached = this.cache.get(code);
    if (cached) cached.dispose();
    this.cache.delete(code);
    this.cacheRaw.delete(code);
  }

  private async listRoomKeys(): Promise<string[]> {
    const pattern = `${this.prefix}room:*`;
    let keys: string[];
    if (this.redis.scan) {
      keys = [];
      let cursor = "0";
      do {
        const [nextCursor, batch] = await this.redis.scan(
          cursor,
          "MATCH",
          pattern,
          "COUNT",
          SCAN_COUNT,
        );
        keys.push(...batch);
        cursor = nextCursor;
      } while (cursor !== "0");
    } else {
      keys = await this.redis.keys(pattern);
    }
    return keys.filter((key) => !key.endsWith(":owner"));
  }

  private async getMany(keys: string[]): Promise<Array<string | null>> {
    if (keys.length === 0) return [];
    if (this.redis.mget) {
      return this.redis.mget(...keys);
    }
    return Promise.all(keys.map((key) => this.redis.get(key)));
  }

  async get(code: string): Promise<Room | undefined> {
    const raw = await this.redis.get(this.roomKey(code));
    if (!raw) {
      this.disposeCached(code);
      return undefined;
    }
    const cached = this.cache.get(code);
    if (cached && this.cacheRaw.get(code) === raw) {
      return cached;
    }
    const envelope = this.parseEnvelope(raw);
    if (!envelope) {
      this.disposeCached(code);
      return undefined;
    }
    if (cached) {
      // Another writer replaced this room; stop the old room's timers before
      // swapping in the fresh instance.
      this.disposeCached(code);
    }
    const room = this.hydrate(envelope.state, true);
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
    const previous = this.cache.get(code);
    if (previous && previous !== room) {
      previous.dispose();
    }
    this.cache.set(code, room);
    this.cacheRaw.set(code, raw);
    await this.redis.set(this.roomKey(code), raw, "EX", this.ttlSeconds);
  }

  async delete(code: string): Promise<boolean> {
    const hadCached = this.cache.has(code);
    this.disposeCached(code);
    const removed = await this.redis.del(this.roomKey(code), this.ownerKey(code));
    this.onRoomRemoved?.(code);
    return hadCached || removed > 0;
  }

  /**
   * Reads every room key straight from Redis so listings/GC reflect changes
   * made by other instances even if this process holds an older cached copy.
   * These restores are passive: they never schedule timers or listeners.
   */
  private async readRoomsFromRedis(): Promise<Room[]> {
    const roomKeys = await this.listRoomKeys();
    const raws = await this.getMany(roomKeys);
    const rooms: Room[] = [];

    for (const raw of raws) {
      const envelope = this.parseEnvelope(raw);
      if (!envelope) continue;
      rooms.push(this.hydrate(envelope.state, false));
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
    const roomKeys = await this.listRoomKeys();
    const raws = await this.getMany(roomKeys);
    const removed: string[] = [];

    for (let idx = 0; idx < roomKeys.length; idx++) {
      const key = roomKeys[idx]!;
      const code = key.slice(`${this.prefix}room:`.length);
      const envelope = this.parseEnvelope(raws[idx] ?? null);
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
        this.disposeCached(code);
        await this.redis.del(key, this.ownerKey(code));
        this.onRoomRemoved?.(code);
        removed.push(code);
      }
    }

    return removed;
  }
}
