import { describe, expect, it } from "vitest";
import { ANSWER_GRACE_MS, type Quiz } from "@quizblast/shared";
import { Room } from "../game/Room.js";
import { FakeClockAndTimers } from "../game/timers.js";
import { RedisStore } from "./RedisStore.js";
import type { RedisLike } from "./redisClient.js";

class FakeRedis implements RedisLike {
  private store = new Map<string, { value: string; expiresAt: number | null }>();
  public lastSetArgs: Array<string | number> = [];

  private prune(key: string) {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt !== null && entry.expiresAt <= Date.now()) {
      this.store.delete(key);
      return undefined;
    }
    return entry;
  }

  async get(key: string): Promise<string | null> {
    return this.prune(key)?.value ?? null;
  }

  async set(key: string, value: string, ...args: Array<string | number>): Promise<unknown> {
    this.lastSetArgs = args;
    const nx = args.includes("NX");
    if (nx && this.prune(key)) return null;
    let expiresAt: number | null = null;
    for (let i = 0; i < args.length; i++) {
      if (args[i] === "EX") {
        expiresAt = Date.now() + Number(args[i + 1]) * 1000;
      } else if (args[i] === "PX") {
        expiresAt = Date.now() + Number(args[i + 1]);
      }
    }
    this.store.set(key, { value, expiresAt });
    return "OK";
  }

  async del(...keys: string[]): Promise<number> {
    let count = 0;
    for (const key of keys) {
      if (this.store.delete(key)) count += 1;
    }
    return count;
  }

  async keys(pattern: string): Promise<string[]> {
    const prefix = pattern.endsWith("*") ? pattern.slice(0, -1) : pattern;
    const now = Date.now();
    const result: string[] = [];
    for (const [key, entry] of this.store.entries()) {
      if (entry.expiresAt !== null && entry.expiresAt <= now) {
        this.store.delete(key);
        continue;
      }
      if (prefix.length === 0 || key.startsWith(prefix)) result.push(key);
    }
    return result;
  }

  async pexpire(key: string, milliseconds: number): Promise<number> {
    const entry = this.prune(key);
    if (!entry) return 0;
    entry.expiresAt = Date.now() + milliseconds;
    return 1;
  }

  rawEntryCount(): number {
    return this.store.size;
  }
}

function makeQuiz(): Quiz {
  return {
    id: "quiz_redis",
    ownerKey: "owner_redis",
    title: "Redis Room Quiz",
    quizType: "trivia",
    genre: "general",
    isPublic: false,
    viewCount: 0,
    likeCount: 0,
    createdAt: "2026-01-01T00:00:00.000Z",
    questions: [
      {
        id: "q0",
        position: 0,
        type: "mcq",
        text: "Ready for Redis?",
        imageUrl: null,
        timeLimitS: 20,
        options: ["A", "B", "C", "D"],
        correct: [1],
      },
    ],
  };
}

describe("RedisStore (§7.9)", () => {
  it("round-trips a Room snapshot through Redis with TTL and rehydrates on another instance", async () => {
    const timers = new FakeClockAndTimers(1_700_000_000_000);
    const redis = new FakeRedis();
    const storeA = new RedisStore(redis, { timers, ttlSeconds: 3600 });

    const room = new Room({
      code: "654321",
      quiz: makeQuiz(),
      hostToken: "host_secret",
      timers,
      settings: { isPublic: true },
      passwordHash: "$2b$10$fakehashfakehashfakehashfakehashfakehashfakehash12",
    });
    const player = room.addParticipant({ name: "Nova", avatarSeed: "bottts:Nova" });
    const spec = room.addParticipant({
      name: "Watcher",
      avatarSeed: "thumbs:W",
      role: "spectator",
    });
    if (!player.ok || !spec.ok) throw new Error("join failed");

    room.start();
    timers.advanceBy(3000);
    expect(room.phase).toBe("QUESTION_ACTIVE");
    expect(room.submitAnswer(player.participant.id, { questionIndex: 0, choice: [1] })).toEqual({
      accepted: true,
    });
    expect(room.phase).toBe("QUESTION_RESULT");

    await storeA.set("654321", room);
    expect(redis.lastSetArgs).toEqual(["EX", 3600]);
    expect(await redis.get("quizblast:room:654321")).toContain('"phase":"QUESTION_RESULT"');

    // Simulate another server instance hydrating the same room from Redis
    const storeB = new RedisStore(redis, { timers });
    const hydrated = await storeB.get("654321");
    expect(hydrated).toBeDefined();
    expect(hydrated?.phase).toBe("QUESTION_RESULT");
    expect(hydrated?.getPlayerCount()).toBe(1);
    expect(hydrated?.getSpectatorCount()).toBe(1);
    expect(hydrated?.getPasswordHash()).toBe(room.getPasswordHash());
    expect(hydrated?.hasPassword()).toBe(true);
    expect(hydrated?.getSettings()).not.toHaveProperty("password");
    expect(hydrated?.getParticipant(player.participant.id)?.score).toBe(1000);
    expect(hydrated?.getLastResultForHost()?.correct).toEqual([1]);
    expect(hydrated?.getLastResultForHost()?.distribution).toEqual([0, 1, 0, 0]);

    // Public room browser sees serialized rooms
    const listed = await storeB.listPublicRooms();
    expect(listed).toHaveLength(1);
    expect(listed[0]).toMatchObject({
      code: "654321",
      quizTitle: "Redis Room Quiz",
      playerCount: 1,
      spectatorCount: 1,
      hasPassword: true,
    });
    expect(hydrated?.getPublicQuestion() ? "correct" in hydrated.getPublicQuestion()! : false).toBe(
      false,
    );

    // Toggling private removes it from /browse listing
    hydrated?.updateSettings({ isPublic: false });
    await storeB.set("654321", hydrated!);
    expect(await storeA.listPublicRooms()).toEqual([]);

    // Delete removes Redis keys + cache
    expect(await storeA.delete("654321")).toBe(true);
    expect(await redis.get("quizblast:room:654321")).toBeNull();
    expect(await storeA.has("654321")).toBe(false);
  });

  it("garbage-collects expired ended and idle-empty rooms from Redis", async () => {
    const timers = new FakeClockAndTimers(1_700_000_000_000);
    const redis = new FakeRedis();
    const store = new RedisStore(redis, {
      timers,
      endedTtlMs: 15 * 60 * 1000,
      idleEmptyTtlMs: 30 * 60 * 1000,
    });

    const ended = new Room({
      code: "111111",
      quiz: makeQuiz(),
      hostToken: "h1",
      timers,
    });
    ended.end();

    const idleEmpty = new Room({
      code: "222222",
      quiz: makeQuiz(),
      hostToken: "h2",
      timers,
    });
    idleEmpty.hostConnected = false;
    idleEmpty.lastActivityAt = timers.now();

    const active = new Room({
      code: "333333",
      quiz: makeQuiz(),
      hostToken: "h3",
      timers,
    });

    await store.set("111111", ended);
    await store.set("222222", idleEmpty);
    await store.set("333333", active);

    expect(await store.gc(timers.now())).toEqual([]);

    timers.advanceBy(16 * 60 * 1000);
    expect(await store.gc(timers.now())).toEqual(["111111"]);
    expect(await redis.get("quizblast:room:111111")).toBeNull();
    expect(await redis.get("quizblast:room:222222")).not.toBeNull();
    expect(await redis.get("quizblast:room:333333")).not.toBeNull();

    timers.advanceBy(15 * 60 * 1000);
    expect(await store.gc(timers.now())).toEqual(["222222"]);
    expect(redis.rawEntryCount()).toBe(1);
  });

  it("returns undefined for missing or corrupted Redis entries", async () => {
    const timers = new FakeClockAndTimers(1_700_000_000_000);
    const redis = new FakeRedis();
    const store = new RedisStore(redis, { timers });
    expect(await store.get("999999")).toBeUndefined();

    await redis.set("quizblast:room:999998", "not-json");
    expect(await store.get("999998")).toBeUndefined();
  });

  it("reschedules countdown, question, auto-advance and host-disconnect timers when rehydrating", async () => {
    const timers = new FakeClockAndTimers(1_700_000_000_000);
    const redis = new FakeRedis();
    const storeA = new RedisStore(redis, { timers });
    const quiz = makeQuiz();

    const room = new Room({
      code: "777777",
      quiz,
      hostToken: "host_secret",
      timers,
      settings: { autoAdvance: true, showLeaderboardEachRound: true },
    });
    const player = room.addParticipant({ name: "Nova", avatarSeed: "bottts:Nova" });
    if (!player.ok) throw new Error("join failed");
    room.handleHostConnect("host_sock");
    room.start();
    timers.advanceBy(1000); // countdown has 2s left
    await storeA.set("777777", room);

    // Restart: a fresh store hydrates and must resume the countdown timer.
    const storeB = new RedisStore(redis, { timers });
    const hydrated = await storeB.get("777777");
    expect(hydrated).toBeDefined();
    expect(hydrated?.phase).toBe("COUNTDOWN");
    hydrated?.rejoinHost("host_reconnected");
    timers.advanceBy(2000);
    expect(hydrated?.phase).toBe("QUESTION_ACTIVE");

    // Timer must also auto-finalize the active question at its deadline.
    timers.advanceBy(20_000 + ANSWER_GRACE_MS);
    expect(hydrated?.phase).toBe("QUESTION_RESULT");

    // Auto-advance timers must be restored from persisted autoAdvanceAt.
    timers.advanceBy(3999);
    expect(hydrated?.phase).toBe("QUESTION_RESULT");
    timers.advanceBy(1);
    expect(hydrated?.phase).toBe("LEADERBOARD");
    timers.advanceBy(5000);
    expect(hydrated?.phase).toBe("PODIUM");

    // If the host was disconnected, auto-pause and abandon timers are restored too.
    const hostless = new Room({
      code: "888888",
      quiz,
      hostToken: "host_secret2",
      timers,
    });
    hostless.start();
    timers.advanceBy(3000);
    hostless.handleHostDisconnect("host_sock");
    await storeA.set("888888", hostless);
    const hydratedHostless = await new RedisStore(redis, { timers }).get("888888");
    expect(hydratedHostless?.phase).toBe("QUESTION_ACTIVE");
    timers.advanceBy(10_000);
    expect(hydratedHostless?.paused).toBe(true);
    expect(hydratedHostless?.pauseReason).toBe("host_disconnected");
    timers.advanceBy(5 * 60 * 1000);
    expect(hydratedHostless?.phase).toBe("ENDED");
  });
});
