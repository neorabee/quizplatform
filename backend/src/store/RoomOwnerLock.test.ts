import { afterEach, describe, expect, it, vi } from "vitest";
import { RoomOwnerLock } from "./RoomOwnerLock.js";
import type { RedisLike } from "./redisClient.js";

class FakeLockRedis implements RedisLike {
  private store = new Map<string, { value: string; expiresAt: number | null }>();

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
    if (args.includes("NX") && this.prune(key)) {
      return null;
    }
    let expiresAt: number | null = null;
    for (let i = 0; i < args.length; i++) {
      if (args[i] === "PX") expiresAt = Date.now() + Number(args[i + 1]);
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
    return Array.from(this.store.keys()).filter((key) => key.startsWith(prefix));
  }

  async pexpire(key: string, milliseconds: number): Promise<number> {
    const entry = this.prune(key);
    if (!entry) return 0;
    entry.expiresAt = Date.now() + milliseconds;
    return 1;
  }
}

afterEach(() => {
  vi.useRealTimers();
});

describe("RoomOwnerLock (§7.9)", () => {
  it("only one instance acquires a room lock at a time and ownership can transfer after release", async () => {
    const redis = new FakeLockRedis();
    const lockA = new RoomOwnerLock(redis, "instance-A", { ttlMs: 5000 });
    const lockB = new RoomOwnerLock(redis, "instance-B", { ttlMs: 5000 });

    expect(await lockA.acquire("445927")).toBe(true);
    expect(await lockA.isOwner("445927")).toBe(true);
    expect(await lockB.acquire("445927")).toBe(false);
    expect(await lockB.isOwner("445927")).toBe(false);

    // Non-owner cannot renew or release
    expect(await lockB.renew("445927")).toBe(false);
    expect(await lockB.release("445927")).toBe(false);
    expect(await lockA.renew("445927")).toBe(true);

    // Different room has its own lock
    expect(await lockB.acquire("112233")).toBe(true);

    expect(await lockA.release("445927")).toBe(true);
    expect(await lockA.isOwner("445927")).toBe(false);
    expect(await lockB.acquire("445927")).toBe(true);
  });

  it("heartbeat renews ownership until stopped, then the lock expires", async () => {
    vi.useFakeTimers();
    const redis = new FakeLockRedis();
    const lock = new RoomOwnerLock(redis, "instance-A", { ttlMs: 50, heartbeatMs: 20 });

    expect(await lock.acquire("123456")).toBe(true);
    const stop = lock.startHeartbeat("123456");

    await vi.advanceTimersByTimeAsync(120);
    expect(await lock.isOwner("123456")).toBe(true);

    stop();
    await vi.advanceTimersByTimeAsync(100);
    expect(await lock.isOwner("123456")).toBe(false);
  });

  it("heartbeat fires onLost when another owner has taken over", async () => {
    vi.useFakeTimers();
    const redis = new FakeLockRedis();
    const lockA = new RoomOwnerLock(redis, "instance-A", { ttlMs: 5000, heartbeatMs: 20 });
    expect(await lockA.acquire("777777")).toBe(true);

    const onLost = vi.fn();
    const stopA = lockA.startHeartbeat("777777", onLost);

    // Simulate another instance stealing the lock key
    await redis.set("quizblast:room:777777:owner", "instance-B", "PX", 5000);

    await vi.advanceTimersByTimeAsync(60);
    expect(onLost).toHaveBeenCalledTimes(1);
    stopA();
  });

  it("replaces and stops heartbeats cleanly and releases all locks on shutdown", async () => {
    vi.useFakeTimers();
    const redis = new FakeLockRedis();
    const lock = new RoomOwnerLock(redis, "instance-A", { ttlMs: 50, heartbeatMs: 20 });
    expect(await lock.acquire("123456")).toBe(true);
    expect(await lock.acquire("654321")).toBe(true);
    const stopFirst = lock.startHeartbeat("123456");
    lock.startHeartbeat("123456"); // must replace, not leak, the first interval
    lock.startHeartbeat("654321");
    await vi.advanceTimersByTimeAsync(40);
    stopFirst();
    expect(await lock.isOwner("123456")).toBe(true);

    await lock.stopAll();
    expect(await lock.isOwner("123456")).toBe(false);
    expect(await lock.isOwner("654321")).toBe(false);
    await vi.advanceTimersByTimeAsync(100);
    expect(await lock.isOwner("123456")).toBe(false);
  });
});
