"use client";

import { useEffect, useMemo } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { Compass, Home, Sparkles } from "lucide-react";
import type { PodiumEntry } from "@quizblast/shared";
import { fireConfettiBurst, fireConfettiCannons } from "@/lib/fx";
import { useReducedMotionPreference } from "@/lib/motion";
import { sound } from "@/lib/sound";
import { useRoomStore } from "@/lib/store";
import { Avatar } from "@/components/game/Avatar";
import { LottieSlot } from "@/components/fx/LottieSlot";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

const PLACE_TONES: Record<number, string> = {
  1: "bg-sun text-ink",
  2: "bg-sky text-ink",
  3: "bg-tangerine text-ink",
};

export function SpectatorPodiumScreen() {
  const reduced = useReducedMotionPreference();
  const ended = useRoomStore((s) => s.ended);
  const phase = useRoomStore((s) => s.phase);
  const quizTitle = useRoomStore((s) => s.quizTitle);

  const podium = useMemo<PodiumEntry[]>(() => ended?.podium ?? [], [ended]);
  const rest = useMemo(() => (ended?.leaderboard ?? []).slice(3), [ended]);
  const podiumKey = podium.map((entry) => `${entry.place}:${entry.playerId}`).join("|");
  const isPodiumPhase = phase === "PODIUM";

  useEffect(() => {
    if (!isPodiumPhase || podium.length === 0) return;
    sound.play("fanfare", 0.8);
    let fanfareBurst: ReturnType<typeof setTimeout> | undefined;
    let burst: ReturnType<typeof setTimeout> | undefined;
    if (!reduced) {
      fanfareBurst = setTimeout(() => fireConfettiCannons(), 350);
      burst = setTimeout(() => fireConfettiBurst({ x: 0.5, y: 0.45 }), 750);
    }
    return () => {
      if (fanfareBurst) clearTimeout(fanfareBurst);
      if (burst) clearTimeout(burst);
    };
  }, [isPodiumPhase, podiumKey, podium.length, reduced]);

  if (!ended) {
    return null;
  }

  const sortedPodium = [...podium].sort((a, b) => a.place - b.place);

  return (
    <main
      className={`relative min-h-dvh overflow-hidden px-4 py-6 text-ink sm:px-6 md:px-8 ${
        isPodiumPhase ? "bg-sun" : "bg-paper"
      }`}
    >
      <div className="relative z-10 mx-auto max-w-4xl">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="hot-pink" tilt={-2}>
              Spectating
            </Badge>
            <Badge tone="ink" tilt={1}>
              Final Podium
            </Badge>
          </div>
          {quizTitle ? (
            <span className="font-mono text-[11px] font-bold tracking-wider uppercase opacity-65">
              {quizTitle}
            </span>
          ) : null}
        </header>

        <section className="mt-3 text-center">
          <h1 className="font-display text-4xl leading-none tracking-tight break-words md:text-6xl">
            {podium[0] ? `${podium[0].name} takes the crown!` : "That's a wrap!"}
          </h1>
          <p className="mt-2 font-mono text-xs font-bold tracking-[0.2em] uppercase opacity-70">
            {ended.stats.totalPlayers} {ended.stats.totalPlayers === 1 ? "player" : "players"} ·{" "}
            {ended.stats.totalQuestions} questions · {Math.round(ended.stats.averageAccuracy * 100)}
            % accuracy
          </p>
        </section>

        {sortedPodium.length > 0 ? (
          <section className="mt-6 space-y-3" aria-label="Top three players">
            {sortedPodium.map((entry, idx) => (
              <motion.div
                key={entry.playerId}
                initial={reduced ? { opacity: 0 } : { opacity: 0, y: 20, scale: 0.94, rotate: -1 }}
                animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
                transition={{
                  type: "spring",
                  stiffness: 380,
                  damping: 24,
                  delay: reduced ? 0 : 0.08 + idx * 0.12,
                }}
                className={`flex items-center gap-3 rounded-2xl border-4 border-ink p-3.5 text-left ${
                  PLACE_TONES[entry.place] ?? "bg-paper text-ink"
                }`}
                style={{ boxShadow: "6px 6px 0px var(--ink)" }}
              >
                <LottieSlot
                  name={entry.place === 1 ? "medal-1" : entry.place === 2 ? "medal-2" : "medal-3"}
                  size={52}
                  label={`${entry.place} place medal`}
                />
                <Avatar
                  seed={entry.avatarSeed}
                  name={entry.name}
                  size={56}
                  selected={entry.place === 1}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-2xl leading-none">{entry.name}</p>
                  <p className="mt-1 font-mono text-xs font-bold opacity-75">
                    #{entry.place} · {entry.correctCount}/{entry.totalQuestions} correct
                  </p>
                </div>
                <div className="shrink-0 text-right font-mono text-xl font-bold md:text-2xl">
                  {entry.score}
                  <span className="block font-sans text-[10px] font-extrabold tracking-wider uppercase">
                    points
                  </span>
                </div>
              </motion.div>
            ))}
          </section>
        ) : null}

        {rest.length > 0 ? (
          <section
            className="mt-6 rounded-3xl border-4 border-ink bg-paper p-4 text-ink md:p-5"
            style={{ boxShadow: "7px 7px 0px var(--ink)" }}
          >
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5" strokeWidth={2.75} />
              <h2 className="font-display text-xl tracking-wide uppercase">The rest of the pack</h2>
            </div>
            <ul className="mt-3 grid grid-cols-2 gap-2.5 md:grid-cols-3">
              {rest.map((player, idx) => (
                <motion.li
                  key={player.id}
                  initial={reduced ? { opacity: 0 } : { opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    type: "spring",
                    stiffness: 380,
                    damping: 24,
                    delay: Math.min(idx * 0.04, 0.4),
                  }}
                  className="flex items-center gap-2 rounded-xl border-[3px] border-ink bg-white p-2"
                >
                  <span className="flex h-7 w-10 shrink-0 items-center justify-center rounded-lg border-2 border-ink bg-ink font-mono text-xs font-bold text-paper">
                    #{player.rank}
                  </span>
                  <Avatar
                    seed={player.avatarSeed}
                    name={player.name}
                    size={34}
                    connected={player.connected}
                  />
                  <span className="min-w-0 flex-1 truncate font-display text-sm">
                    {player.name}
                  </span>
                  <span className="shrink-0 font-mono text-xs font-bold">{player.score}</span>
                </motion.li>
              ))}
            </ul>
          </section>
        ) : null}

        <footer className="mt-7 flex flex-wrap items-center justify-center gap-3 pb-2">
          {isPodiumPhase ? (
            <div className="flex items-center gap-2 text-sm font-extrabold text-ink/80">
              <LottieSlot name="loading-dots" size={30} />
              Waiting for the host to wrap up…
            </div>
          ) : (
            <>
              <Link href="/browse">
                <Button variant="primary" size="md">
                  <Compass className="h-5 w-5" strokeWidth={2.75} />
                  Back to Browse
                </Button>
              </Link>
              <Link href="/">
                <Button variant="paper" size="md">
                  <Home className="h-5 w-5" strokeWidth={2.75} />
                  Home
                </Button>
              </Link>
            </>
          )}
        </footer>
      </div>
    </main>
  );
}
