export type TimerHandle = unknown;

export interface ClockAndTimers {
  now(): number;
  setTimeout(callback: () => void, delayMs: number): TimerHandle;
  clearTimeout(handle: TimerHandle): void;
}

export const systemClockAndTimers: ClockAndTimers = {
  now: () => Date.now(),
  setTimeout: (cb, ms) => globalThis.setTimeout(cb, ms),
  clearTimeout: (handle) => {
    if (handle !== undefined && handle !== null) {
      globalThis.clearTimeout(handle as ReturnType<typeof globalThis.setTimeout>);
    }
  },
};

interface ScheduledTask {
  id: number;
  dueAt: number;
  callback: () => void;
  cancelled: boolean;
}

/**
 * Deterministic clock & timer scheduler for pure unit testing (zero real-time sleeps).
 */
export class FakeClockAndTimers implements ClockAndTimers {
  private currentMs: number;
  private nextId = 1;
  private tasks: ScheduledTask[] = [];

  constructor(initialEpochMs = 1_700_000_000_000) {
    this.currentMs = initialEpochMs;
  }

  now(): number {
    return this.currentMs;
  }

  setTimeout(callback: () => void, delayMs: number): TimerHandle {
    const task: ScheduledTask = {
      id: this.nextId++,
      dueAt: this.currentMs + Math.max(0, delayMs),
      callback,
      cancelled: false,
    };
    this.tasks.push(task);
    return task.id;
  }

  clearTimeout(handle: TimerHandle): void {
    const id = typeof handle === "number" ? handle : -1;
    const found = this.tasks.find((t) => t.id === id);
    if (found) {
      found.cancelled = true;
    }
  }

  advanceBy(deltaMs: number): void {
    if (deltaMs < 0) {
      throw new Error("Cannot advance FakeClock backwards");
    }
    const target = this.currentMs + deltaMs;

    while (true) {
      let earliest: ScheduledTask | undefined;
      for (const task of this.tasks) {
        if (!task.cancelled && task.dueAt <= target) {
          if (
            !earliest ||
            task.dueAt < earliest.dueAt ||
            (task.dueAt === earliest.dueAt && task.id < earliest.id)
          ) {
            earliest = task;
          }
        }
      }

      if (!earliest) {
        break;
      }

      earliest.cancelled = true;
      this.currentMs = earliest.dueAt;
      earliest.callback();
    }

    this.currentMs = target;
    this.tasks = this.tasks.filter((t) => !t.cancelled);
  }
}
