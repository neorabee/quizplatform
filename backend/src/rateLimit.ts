export interface RateLimitDecision {
  allowed: boolean;
  retryAfterMs: number;
}

export interface TokenBucketOptions {
  capacity: number;
  /** Tokens added per second. */
  refillPerSecond: number;
  maxKeys?: number;
}

/**
 * Small in-process token bucket keyed by an arbitrary client key.
 * Intended for per-IP / per-account abuse limits on a single backend instance.
 */
export class TokenBucketLimiter {
  private readonly capacity: number;
  private readonly refillPerSecond: number;
  private readonly maxKeys: number;
  private readonly buckets = new Map<string, { tokens: number; updatedAt: number }>();

  constructor(options: TokenBucketOptions) {
    this.capacity = Math.max(1, options.capacity);
    this.refillPerSecond = Math.max(0.000001, options.refillPerSecond);
    this.maxKeys = options.maxKeys ?? 50_000;
  }

  consume(key: string, cost = 1, now = Date.now()): RateLimitDecision {
    let bucket = this.buckets.get(key);
    if (!bucket) {
      bucket = { tokens: this.capacity, updatedAt: now };
    } else {
      const elapsedSec = Math.max(0, (now - bucket.updatedAt) / 1000);
      bucket.tokens = Math.min(this.capacity, bucket.tokens + elapsedSec * this.refillPerSecond);
      bucket.updatedAt = now;
    }

    if (bucket.tokens >= cost) {
      bucket.tokens -= cost;
      this.buckets.set(key, bucket);
      this.pruneIfNeeded();
      return { allowed: true, retryAfterMs: 0 };
    }

    this.buckets.set(key, bucket);
    const missing = cost - bucket.tokens;
    return {
      allowed: false,
      retryAfterMs: Math.max(1, Math.ceil((missing / this.refillPerSecond) * 1000)),
    };
  }

  reset(key?: string): void {
    if (key === undefined) {
      this.buckets.clear();
    } else {
      this.buckets.delete(key);
    }
  }

  private pruneIfNeeded(): void {
    if (this.buckets.size <= this.maxKeys) return;
    const now = Date.now();
    for (const [key, bucket] of this.buckets) {
      const elapsedSec = Math.max(0, (now - bucket.updatedAt) / 1000);
      const tokens = Math.min(
        this.capacity,
        bucket.tokens + elapsedSec * this.refillPerSecond,
      );
      if (tokens >= this.capacity) {
        this.buckets.delete(key);
      }
    }
    while (this.buckets.size > this.maxKeys) {
      const oldest = this.buckets.keys().next().value;
      if (oldest === undefined) break;
      this.buckets.delete(oldest);
    }
  }
}

export interface FailureLockoutOptions {
  maxFailures: number;
  windowMs: number;
  maxKeys?: number;
}

/** Tracks failed authentication attempts and locks a key for a fixed window. */
export class FailureLockout {
  private readonly maxFailures: number;
  private readonly windowMs: number;
  private readonly maxKeys: number;
  private readonly entries = new Map<string, { count: number; resetAt: number }>();

  constructor(options: FailureLockoutOptions) {
    this.maxFailures = Math.max(1, options.maxFailures);
    this.windowMs = Math.max(1, options.windowMs);
    this.maxKeys = options.maxKeys ?? 10_000;
  }

  check(key: string, now = Date.now()): RateLimitDecision {
    const entry = this.entries.get(key);
    if (!entry) return { allowed: true, retryAfterMs: 0 };
    if (entry.resetAt <= now) {
      this.entries.delete(key);
      return { allowed: true, retryAfterMs: 0 };
    }
    if (entry.count < this.maxFailures) {
      return { allowed: true, retryAfterMs: 0 };
    }
    return { allowed: false, retryAfterMs: Math.max(1, entry.resetAt - now) };
  }

  recordFailure(key: string, now = Date.now()): void {
    const entry = this.entries.get(key);
    if (!entry || entry.resetAt <= now) {
      this.entries.set(key, { count: 1, resetAt: now + this.windowMs });
    } else {
      entry.count += 1;
    }
    if (this.entries.size > this.maxKeys) {
      for (const [candidate, value] of this.entries) {
        if (value.resetAt <= now) this.entries.delete(candidate);
      }
    }
    while (this.entries.size > this.maxKeys) {
      const oldest = this.entries.keys().next().value;
      if (oldest === undefined) break;
      this.entries.delete(oldest);
    }
  }

  clear(key: string): void {
    this.entries.delete(key);
  }
}

export function retryAfterSeconds(retryAfterMs: number): number {
  return Math.max(1, Math.ceil(retryAfterMs / 1000));
}
