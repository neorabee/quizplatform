import type { RedisLike } from "./redisClient.js";

export interface RoomOwnerLockOptions {
  prefix?: string;
  /** Lock TTL in ms (default 5000, per §7.9) */
  ttlMs?: number;
  /** Heartbeat renewal interval in ms (default 2000) */
  heartbeatMs?: number;
}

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
    if (!(await this.isOwner(code))) return false;
    await this.redis.pexpire(this.key(code), this.ttlMs);
    return true;
  }

  async release(code: string): Promise<boolean> {
    if (!(await this.isOwner(code))) return false;
    await this.redis.del(this.key(code));
    return true;
  }

  startHeartbeat(code: string, onLost?: () => void): () => void {
    const timer = setInterval(() => {
      void this.renew(code)
        .then((stillOwner) => {
          if (!stillOwner) {
            clearInterval(timer);
            onLost?.();
          }
        })
        .catch(() => {
          // Transient Redis error - try again on the next beat
        });
    }, this.heartbeatMs);
    timer.unref?.();
    return () => clearInterval(timer);
  }
}
