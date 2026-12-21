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
import { UserMenu } from "@/components/auth/UserMenu";
import { LottieSlot } from "@/components/fx/LottieSlot";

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
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#070511]/75 px-4 py-4 text-white backdrop-blur-xl md:px-8">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3 md:gap-4">
            <Link
              href="/"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.045] px-3.5 py-2 font-display text-sm font-extrabold transition-colors hover:border-white/20 hover:bg-white/[0.08]"
              style={{ boxShadow: "var(--shadow-xs)" }}
            >
              <ArrowLeft className="h-4 w-4" strokeWidth={2.75} />
              Home
            </Link>
            <h1
              className="flex items-center gap-2 font-display text-3xl font-extrabold tracking-tight md:text-4xl"
              style={{ textShadow: "3px 4px 0 rgba(10, 4, 22, 0.45)" }}
            >
              <span className="flex h-10 w-10 -rotate-3 items-center justify-center rounded-[0.8rem_1.05rem_0.75rem_1.1rem/1rem_0.75rem_1.1rem_0.85rem] border-2 border-[#2b1947] bg-[#7dd3fc] text-[#0c2a44] shadow-[2px_3px_0_rgba(10,4,22,0.35)]">
                <Compass className="h-6 w-6" strokeWidth={2.9} />
              </span>
              Public Rooms
            </h1>
            <Badge tone="hot-pink" tilt={-2}>
              Live Board
            </Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <UserMenu />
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
              className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-[1.1rem_1.4rem_1.05rem_1.45rem/1.35rem_1.05rem_1.45rem_1.15rem] border-[2.5px] border-[#2b1947] bg-[#fda4af] p-4 font-display font-extrabold text-[#3d0a1c] shadow-[3px_4px_0_rgba(10,4,22,0.4)]"
            >
              <span>{error}</span>
              <Button variant="paper" size="sm" onClick={() => void loadRooms(true)}>
                Try Again
              </Button>
            </motion.div>
          ) : null}
        </AnimatePresence>

        {loading ? (
          <div className="flex min-h-64 flex-col items-center justify-center gap-4 p-8">
            <LottieSlot name="loading-dots" size={72} />
            <p className="font-display text-2xl font-extrabold">Scouting the public rooms…</p>
          </div>
        ) : rooms.length === 0 ? (
          <div className="paper-card relative mx-auto max-w-2xl rotate-[-0.6deg] p-6 text-center md:p-10">
            <span
              aria-hidden="true"
              className="tape -top-3 left-1/2 -ml-9 !w-18 !bg-[#7dd3fc]/80"
            />
            <Badge tone="sky" tilt={-2}>
              Quiet in here…
            </Badge>
            <div className="mt-4 flex justify-center">
              <LottieSlot name="waiting-lobby" size={96} />
            </div>
            <h2 className="mt-3 font-display text-3xl font-extrabold text-[#24143f] md:text-4xl">
              No public parties right now.
            </h2>
            <p className="mx-auto mt-2 max-w-md font-sans text-base font-bold text-[#24143f]/80">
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
                        <span className="paper-card rotate-2 px-2.5 py-0.5 font-mono text-lg font-bold">
                          {formatRoomCode(room.code)}
                        </span>
                      </div>

                      <h2 className="mt-3.5 font-display text-2xl leading-tight font-extrabold break-words md:text-3xl">
                        {room.quizTitle}
                      </h2>

                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        {room.hasPassword ? (
                          <span className="inline-flex -rotate-1 items-center gap-1 rounded-[0.8rem_1.05rem_0.75rem_1.1rem/1rem_0.75rem_1.1rem_0.85rem] border-2 border-[#2b1947] bg-[#fde047] px-2.5 py-1 font-display text-xs font-extrabold text-[#2b1947] shadow-[2px_2px_0_rgba(10,4,22,0.3)]">
                            <Lock className="h-3.5 w-3.5" strokeWidth={2.9} />
                            Password
                          </span>
                        ) : (
                          <span className="rounded-[0.8rem_1.05rem_0.75rem_1.1rem/1rem_0.75rem_1.1rem_0.85rem] border-2 border-[#2b1947] bg-[#fff4dc] px-2.5 py-1 font-display text-xs font-extrabold text-[#2b1947] shadow-[2px_2px_0_rgba(10,4,22,0.3)]">
                            Open Door
                          </span>
                        )}
                        {room.locked ? (
                          <span className="inline-flex rotate-1 items-center gap-1 rounded-[0.8rem_1.05rem_0.75rem_1.1rem/1rem_0.75rem_1.1rem_0.85rem] border-2 border-[#2b1947] bg-[#fda4af] px-2.5 py-1 font-display text-xs font-extrabold text-[#3d0a1c] shadow-[2px_2px_0_rgba(10,4,22,0.3)]">
                            <Lock className="h-3.5 w-3.5" strokeWidth={2.9} />
                            Locked
                          </span>
                        ) : null}
                      </div>

                      <div className="mt-4 flex flex-wrap items-center gap-2.5">
                        <span className="inline-flex items-center gap-1.5 rounded-[0.9rem_1.15rem_0.85rem_1.2rem/1.1rem_0.85rem_1.2rem_0.95rem] border-2 border-[#fff4dc]/60 bg-[#1a1238]/60 px-3 py-1 font-mono text-sm font-bold text-[#fff7e8]">
                          <Users className="h-4 w-4" strokeWidth={2.9} />
                          <NumberFlow value={room.playerCount} />
                          <span className="font-display text-sm font-extrabold">players</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-[0.9rem_1.15rem_0.85rem_1.2rem/1.1rem_0.85rem_1.2rem_0.95rem] border-2 border-[#fff4dc]/60 bg-[#1a1238]/60 px-3 py-1 font-mono text-sm font-bold text-[#fff7e8]">
                          <Eye className="h-4 w-4" strokeWidth={2.9} />
                          <NumberFlow value={room.spectatorCount} />
                          <span className="font-display text-sm font-extrabold">watching</span>
                        </span>
                      </div>

                      <div className="mt-auto pt-5">
                        {joinable ? (
                          <Link href={`/join/${room.code}`} className="block">
                            <Button variant="primary" size="md" className="w-full">
                              <Rocket className="h-5 w-5" strokeWidth={2.75} />
                              Join or Watch
                            </Button>
                          </Link>
                        ) : (
                          <Button variant="paper" size="md" disabled className="w-full">
                            Locked - can&apos;t join yet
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

        <p className="mt-8 text-center font-display text-sm font-bold text-[#fff4dc]/80">
          Auto-refreshes every 5 seconds · {rooms.length}{" "}
          {rooms.length === 1 ? "public room" : "public rooms"} live
        </p>
      </main>
    </div>
  );
}
