"use client";

import { useEffect, useState } from "react";
import type { Socket } from "socket.io-client";
import { SOCKET_EVENTS, type TimePongPayload } from "@quizblast/shared";
import { getSocketClient } from "./socket";

let bestOffsetMs = 0;
let clockSynced = false;

const PING_SAMPLES = 5;
const RESYNC_INTERVAL_MS = 30_000;

export function getClockOffset(): number {
  return bestOffsetMs;
}

export function isClockSynced(): boolean {
  return clockSynced;
}

export function getServerNow(): number {
  return Date.now() + bestOffsetMs;
}

function pingOnce(
  socket: Socket,
  timeoutMs = 1200,
): Promise<{ t0: number; t1: number; serverNow: number }> {
  return new Promise((resolve, reject) => {
    const t0 = Date.now();
    let settled = false;

    const cleanup = () => {
      clearTimeout(timer);
      socket.off(SOCKET_EVENTS.TIME_PONG, onPong);
    };

    const onPong = (raw: unknown) => {
      const payload = raw as Partial<TimePongPayload>;
      if (!payload || typeof payload.t0 !== "number" || typeof payload.serverNow !== "number") {
        return;
      }
      if (payload.t0 !== t0) return;
      if (settled) return;
      settled = true;
      cleanup();
      resolve({ t0, t1: Date.now(), serverNow: payload.serverNow });
    };

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error("time:ping timed out"));
    }, timeoutMs);

    socket.on(SOCKET_EVENTS.TIME_PONG, onPong);
    socket.emit(SOCKET_EVENTS.TIME_PING, { t0 });
  });
}

export async function syncClock(socket: Socket, samples = PING_SAMPLES): Promise<number> {
  if (!socket.connected) {
    return bestOffsetMs;
  }

  const results: Array<{ offset: number; rtt: number }> = [];

  for (let i = 0; i < samples; i++) {
    if (!socket.connected) break;
    try {
      const { t0, t1, serverNow } = await pingOnce(socket);
      const rtt = t1 - t0;
      // offset = serverNow + rtt/2 - Date.now() (at receive time)
      const offset = serverNow + rtt / 2 - t1;
      results.push({ offset, rtt });
    } catch {
      // Skip failed sample; others may still succeed
    }
  }

  if (results.length > 0) {
    results.sort((a, b) => a.rtt - b.rtt);
    const best = results[0];
    if (best) {
      bestOffsetMs = best.offset;
      clockSynced = true;
    }
  }

  return bestOffsetMs;
}

export interface ServerClockHandle {
  offsetMs: number;
  synced: boolean;
  now: number;
  getServerNow: () => number;
}

/**
 * Syncs the server clock on connect (5 quick pings) and every 30s.
 * Use `getServerNow()` with requestAnimationFrame countdown hooks (§7.3).
 */
export function useServerClock(socketOverride?: Socket | null): ServerClockHandle {
  const [state, setState] = useState({ offsetMs: getClockOffset(), synced: false });

  useEffect(() => {
    const socket = socketOverride ?? getSocketClient();
    let active = true;

    const runSync = async () => {
      await syncClock(socket);
      if (!active) return;
      setState({ offsetMs: getClockOffset(), synced: isClockSynced() });
    };

    const onConnect = () => {
      void runSync();
    };

    if (socket.connected) {
      void runSync();
    }
    socket.on("connect", onConnect);

    const interval = setInterval(() => {
      if (socket.connected) {
        void runSync();
      }
    }, RESYNC_INTERVAL_MS);

    return () => {
      active = false;
      socket.off("connect", onConnect);
      clearInterval(interval);
    };
  }, [socketOverride]);

  return {
    offsetMs: state.offsetMs,
    synced: state.synced,
    now: Date.now() + state.offsetMs,
    getServerNow: () => Date.now() + state.offsetMs,
  };
}

/**
 * requestAnimationFrame-driven remaining time for the synced countdown.
 * Countdown UI = endsAt - (Date.now() + offset), never setInterval (§7.3).
 */
export function useCountdownRemaining(
  endsAt: number | null | undefined,
  offsetMs = 0,
  paused = false,
): number {
  const [lastNow, setLastNow] = useState(() => Date.now() + offsetMs);

  useEffect(() => {
    if (!endsAt || paused) {
      return;
    }

    let raf = 0;
    const tick = () => {
      setLastNow(Date.now() + offsetMs);
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [endsAt, offsetMs, paused]);

  if (!endsAt) return 0;
  if (paused) return Math.max(0, endsAt - lastNow);
  return Math.max(0, endsAt - (Date.now() + offsetMs));
}
