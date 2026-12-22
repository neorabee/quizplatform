import type { RedisLike } from "./redisClient.js";

export interface RoomOwnerLockOptions {
  prefix?: string;
  /** Lock TTL in ms (default 5000, per §7.9) */
  ttlMs?: number;
  /** Heartbeat renewal interval in ms (default 2000) */
  heartbeatMs?: number;
}

const RENEW_SCRIPT = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("pexpire", KEYS[1], ARGV[2])
end
return 0
`;

const RELEASE_SCRIPT = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
end
return 0
`;

/**
 * Per-room timer ownership lock stored in Redis:
 *   SET quizblast:room:<code>:owner <instanceId> NX PX 5000
 * Only the owner instance runs timers; it renews the lock with a heartbeat.
 */
export class RoomOwnerLock {
  private readonly redis: RedisLike;
  private readonly instanceId: string;
  private readonly prefix: string;
  private readonly ttlMs: number;
  private readonly heartbeatMs: number;
  private readonly heartbeats = new Map<string, () => void>();

  constructor(redis: RedisLike, instanceId: string, options: RoomOwnerLockOptions = {}) {
    this.redis = redis;
    this.instanceId = instanceId;
    this.prefix = options.prefix ?? "quizblast:";
    this.ttlMs = options.ttlMs ?? 5000;
    this.heartbeatMs = options.heartbeatMs ?? 2000;
  }

  key(code: string): string {
    return `${this.prefix}room:${code}:owner`;
  }

  async acquire(code: string): Promise<boolean> {
    const result = await this.redis.set(this.key(code), this.instanceId, "PX", this.ttlMs, "NX");
    return result === "OK";
  }

  async isOwner(code: string): Promise<boolean> {
    return (await this.redis.get(this.key(code))) === this.instanceId;
  }

  async renew(code: string): Promise<boolean> {
    if (this.redis.eval) {
      const result = await this.redis.eval(
        RENEW_SCRIPT,
        1,
        this.key(code),
        this.instanceId,
        this.ttlMs,
      );
      return Number(result) === 1;
    }
    if (!(await this.isOwner(code))) return false;
    await this.redis.pexpire(this.key(code), this.ttlMs);
    return true;
  }

  async release(code: string): Promise<boolean> {
    if (this.redis.eval) {
      const result = await this.redis.eval(
        RELEASE_SCRIPT,
        1,
        this.key(code),
        this.instanceId,
      );
      return Number(result) === 1;
    }
    if (!(await this.isOwner(code))) return false;
    await this.redis.del(this.key(code));
    return true;
  }

  startHeartbeat(code: string, onLost?: () => void): () => void {
    this.stopHeartbeat(code);
    let stopped = false;
    const stop = () => {
      if (stopped) return;
      stopped = true;
      clearInterval(timer);
      if (this.heartbeats.get(code) === stop) {
        this.heartbeats.delete(code);
      }
    };
    const timer = setInterval(() => {
      if (stopped) return;
      void this.renew(code)
        .then((stillOwner) => {
          if (stillOwner || stopped) return;
          stop();
          onLost?.();
        })
        .catch(() => {
          // Transient Redis error - try again on the next beat
        });
    }, this.heartbeatMs);
    timer.unref?.();
    this.heartbeats.set(code, stop);
    return stop;
  }

  stopHeartbeat(code: string): void {
    const stop = this.heartbeats.get(code);
    if (stop) stop();
  }

  async releaseAndStop(code: string): Promise<boolean> {
    this.stopHeartbeat(code);
    return this.release(code);
  }

  async stopAll(): Promise<void> {
    const codes = Array.from(this.heartbeats.keys());
    for (const code of codes) {
      await this.releaseAndStop(code).catch(() => undefined);
    }
  }
}
