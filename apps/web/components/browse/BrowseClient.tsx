"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import NumberFlow from "@number-flow/react";
import { ArrowLeft, Compass, Eye, Lock, RefreshCw, Rocket, Users } from "lucide-react";
import { formatRoomCode, type PublicRoomListing, type RoomPhase } from "@quizblast/shared";
import { listPublicRooms } from "@/lib/api";
import { useReducedMotionPreference } from "@/lib/motion";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { LottieSlot } from "@/components/fx/LottieSlot";
import { FloatingShapes } from "@/components/fx/FloatingShapes";

const CARD_TONES = ["sun", "sky", "lime", "tangerine"] as const;

const PHASE_LABELS: Record<RoomPhase, string> = {
  LOBBY: "Lobby open",
  COUNTDOWN: "Starting soon",
  QUESTION_ACTIVE: "Question live",
  QUESTION_RESULT: "Reveal time",
  LEADERBOARD: "Leaderboard",
  PODIUM: "Podium",
  ENDED: "Ended",
};

const POLL_MS = 5000;

export function BrowseClient() {
  const reduced = useReducedMotionPreference();
  const [rooms, setRooms] = useState<PublicRoomListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadRooms = useCallback(async (initial: boolean) => {
    if (initial) setLoading(true);
    setRefreshing(true);
    try {
      const items = await listPublicRooms();
      setRooms(items);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't load public rooms.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadRooms(true);
    const interval = setInterval(() => {
      void loadRooms(false);
    }, POLL_MS);
    return () => clearInterval(interval);
  }, [loadRooms]);

  return (
    <div className="min-h-screen bg-paper">
      <header className="relative overflow-hidden border-b-4 border-ink bg-sun px-4 py-4 text-ink md:px-8">
        <FloatingShapes className="opacity-40" />
        <div className="relative z-10 mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3 md:gap-4">
            <Link
              href="/"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border-[3px] border-ink bg-paper px-3.5 py-2 font-display text-sm tracking-wider uppercase"
              style={{ boxShadow: "3px 3px 0px var(--ink)" }}
            >
              <ArrowLeft className="h-4 w-4" strokeWidth={2.75} />
              Home
            </Link>
            <h1 className="flex items-center gap-2 font-display text-3xl tracking-tight md:text-4xl">
              <Compass className="h-8 w-8" strokeWidth={2.75} />
              Public Rooms
            </h1>
            <Badge tone="hot-pink" tilt={-2}>
              Live Board
            </Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="paper"
              size="sm"
              onClick={() => void loadRooms(false)}
              disabled={refreshing}
            >
              <RefreshCw
                className={`h-4 w-4 ${refreshing && !reduced ? "animate-spin" : ""}`}
                strokeWidth={2.75}
              />
              {refreshing ? "Refreshing…" : "Refresh"}
            </Button>
            <Link href="/host/new">
              <Button variant="primary" size="sm">
                <Rocket className="h-4 w-4" strokeWidth={2.75} />
                Forge a Quiz
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 md:px-8">
        <AnimatePresence>
          {error ? (
            <motion.div
              role="alert"
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-4 border-ink bg-wrong p-4 font-bold text-paper"
              style={{ boxShadow: "5px 5px 0px var(--ink)" }}
            >
              <span>{error}</span>
              <Button variant="paper" size="sm" onClick={() => void loadRooms(true)}>
                Try Again
              </Button>
            </motion.div>
          ) : null}
        </AnimatePresence>

        {loading ? (
          <div className="flex min-h-64 flex-col items-center justify-center gap-4 rounded-2xl border-4 border-ink bg-paper p-8">
            <LottieSlot name="loading-dots" size={72} />
            <p className="font-display text-2xl">Scouting the public rooms…</p>
          </div>
        ) : rooms.length === 0 ? (
          <div
            className="mx-auto max-w-2xl rounded-3xl border-4 border-ink bg-paper p-6 text-center md:p-10"
            style={{ boxShadow: "8px 8px 0px var(--ink)" }}
          >
            <Badge tone="sky" tilt={-2}>
              Quiet in here…
            </Badge>
            <div className="mt-4 flex justify-center">
              <LottieSlot name="waiting-lobby" size={96} />
            </div>
            <h2 className="mt-3 font-display text-3xl md:text-4xl">No public parties right now.</h2>
            <p className="mx-auto mt-2 max-w-md text-base font-bold text-ink/80">
              Every public room shows up here automatically with live player counts. Host a quiz and
              flip your room to public in the lobby to claim the first spot.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link href="/host/new">
                <Button variant="sun" size="lg">
                  <Rocket className="h-5 w-5" strokeWidth={2.75} />
                  Forge a Quiz
                </Button>
              </Link>
              <Link href="/host/library">
                <Button variant="paper" size="lg">
                  Open the Vault
                </Button>
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            <AnimatePresence initial={false}>
              {rooms.map((room, idx) => {
                const tone = CARD_TONES[idx % CARD_TONES.length] ?? "sun";
                const joinable = !room.locked && room.phase !== "ENDED";
                return (
                  <motion.div
                    key={room.code}
                    layout
                    initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.9, y: 18 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.9, y: -12 }}
                    transition={{
                      type: "spring",
                      stiffness: 380,
                      damping: 24,
                      delay: reduced ? 0 : Math.min(idx * 0.06, 0.36),
                    }}
                  >
                    <Card
                      tone={tone}
                      tilt={idx % 2 === 0 ? -1 : 1}
                      className="flex h-full flex-col p-4 md:p-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Badge tone="paper" tilt={-2}>
                          {PHASE_LABELS[room.phase]}
                        </Badge>
                        <span className="font-mono text-xl font-bold tracking-wider">
                          {formatRoomCode(room.code)}
                        </span>
                      </div>

                      <h2 className="mt-3 font-display text-2xl leading-tight break-words md:text-3xl">
                        {room.quizTitle}
                      </h2>

                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        {room.hasPassword ? (
                          <span className="inline-flex items-center gap-1 rounded-full border-[3px] border-ink bg-paper px-2.5 py-1 font-mono text-[11px] font-bold uppercase">
                            <Lock className="h-3.5 w-3.5" strokeWidth={2.75} />
                            Password
                          </span>
                        ) : (
                          <span className="rounded-full border-[3px] border-ink bg-paper px-2.5 py-1 font-mono text-[11px] font-bold uppercase">
                            Open Door
                          </span>
                        )}
                        {room.locked ? (
                          <span className="inline-flex items-center gap-1 rounded-full border-[3px] border-ink bg-wrong px-2.5 py-1 font-mono text-[11px] font-bold text-paper uppercase">
                            <Lock className="h-3.5 w-3.5" strokeWidth={2.75} />
                            Locked
                          </span>
                        ) : null}
                      </div>

                      <div className="mt-4 flex flex-wrap items-center gap-2.5">
                        <span className="inline-flex items-center gap-1.5 rounded-full border-[3px] border-ink bg-paper px-3 py-1 font-mono text-sm font-bold text-ink">
                          <Users className="h-4 w-4" strokeWidth={2.75} />
                          <NumberFlow value={room.playerCount} />
                          <span className="font-sans text-[10px] font-extrabold tracking-wider uppercase">
                            players
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-full border-[3px] border-ink bg-paper px-3 py-1 font-mono text-sm font-bold text-ink">
                          <Eye className="h-4 w-4" strokeWidth={2.75} />
                          <NumberFlow value={room.spectatorCount} />
                          <span className="font-sans text-[10px] font-extrabold tracking-wider uppercase">
                            watching
                          </span>
                        </span>
                      </div>

                      <div className="mt-auto pt-5">
                        {joinable ? (
                          <Link href={`/join/${room.code}`} className="block">
                            <Button variant="primary" size="md" pill className="w-full">
                              <Rocket className="h-5 w-5" strokeWidth={2.75} />
                              Join or Watch
                            </Button>
                          </Link>
                        ) : (
                          <Button variant="paper" size="md" pill disabled className="w-full">
                            Locked — can&apos;t join yet
                          </Button>
                        )}
                      </div>
                    </Card>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        )}

        <p className="mt-8 text-center font-mono text-[11px] font-bold text-ink/55 uppercase">
          Auto-refreshes every 5 seconds · {rooms.length}{" "}
          {rooms.length === 1 ? "public room" : "public rooms"} live
        </p>
      </main>
    </div>
  );
}
