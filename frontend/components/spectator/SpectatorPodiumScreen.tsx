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
  1: "border-[#2b1947] bg-[radial-gradient(80%_70%_at_15%_0%,rgba(255,255,255,0.42)_0%,transparent_55%),linear-gradient(120deg,#fde047_0%,#fbbf24_100%)] text-[#2b1947]",
  2: "border-[#2b1947] bg-[radial-gradient(80%_70%_at_15%_0%,rgba(255,255,255,0.5)_0%,transparent_55%),linear-gradient(120deg,#f1f5f9_0%,#cbd5e1_100%)] text-[#1e293b]",
  3: "border-[#2b1947] bg-[radial-gradient(80%_70%_at_15%_0%,rgba(255,255,255,0.4)_0%,transparent_55%),linear-gradient(120deg,#fdba74_0%,#fb923c_100%)] text-[#3d1a0d]",
};

export function SpectatorPodiumScreen() {
  const reduced = useReducedMotionPreference();
  const ended = useRoomStore((s) => s.ended);
  const phase = useRoomStore((s) => s.phase);
  const quizTitle = useRoomStore((s) => s.quizTitle);

  const podium = useMemo<PodiumEntry[]>(() => ended?.podium ?? [], [ended]);
  const rest = useMemo(() => (ended?.leaderboard ?? []).slice(3), [ended]);
  const restShown = rest.slice(0, 60);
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
    <main className="relative min-h-dvh overflow-hidden px-4 py-6 text-[#fff7e8] sm:px-6 md:px-8">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 transition-opacity duration-500"
        style={{
          background: isPodiumPhase
            ? "radial-gradient(90% 70% at 50% 30%, rgba(253,224,71,0.2) 0%, transparent 66%)"
            : "radial-gradient(90% 70% at 50% 30%, rgba(139,92,246,0.16) 0%, transparent 66%)",
        }}
      />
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
            <span className="font-display text-sm font-bold text-[#fff4dc]/80">{quizTitle}</span>
          ) : null}
        </header>

        <section className="mt-4 text-center">
          <h1
            className="text-gradient font-display text-4xl leading-none font-extrabold tracking-tight break-words md:text-6xl"
            style={{ filter: "drop-shadow(4px 5px 0 #24143f)" }}
          >
            {podium[0] ? `${podium[0].name} takes the crown!` : "That's a wrap!"}
          </h1>
          <p className="mt-2 font-display text-base font-bold text-[#fff4dc]/90">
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
                className={`flex items-center gap-3 rounded-[1.4rem_1.9rem_1.5rem_2rem/1.8rem_1.4rem_2rem_1.55rem] border-[2.5px] p-3.5 text-left shadow-[0_6px_0_rgba(10,4,22,0.4)] ${
                  entry.place === 2 ? "-rotate-1" : entry.place === 3 ? "rotate-1" : ""
                } ${PLACE_TONES[entry.place] ?? "border-[#2b1947] bg-[#fff4dc] text-[#2b1947]"}`}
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
                  <p className="truncate font-display text-2xl leading-none font-extrabold">
                    {entry.name}
                  </p>
                  <p className="mt-1 font-mono text-xs font-bold opacity-80">
                    #{entry.place} · {entry.correctCount}/{entry.totalQuestions} correct
                  </p>
                </div>
                <div className="shrink-0 text-right font-mono text-xl font-bold md:text-2xl">
                  {entry.score}
                  <span className="block font-display text-sm font-extrabold opacity-90">
                    points
                  </span>
                </div>
              </motion.div>
            ))}
          </section>
        ) : null}

        {rest.length > 0 ? (
          <section className="relative mt-6 rounded-[2rem_2.5rem_2.1rem_2.7rem/2.4rem_2rem_2.7rem_2.2rem] border-[2.5px] border-[#fff4dc]/65 bg-[#1a1238]/78 p-4 text-[#fff7e8] shadow-[0_6px_0_rgba(10,4,22,0.36)] backdrop-blur-md md:p-5">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 -rotate-3 items-center justify-center rounded-[0.7rem_0.95rem_0.65rem_1rem/0.9rem_0.65rem_1rem_0.75rem] border-2 border-[#2b1947] bg-[#fde047] text-[#2b1947] shadow-[2px_2px_0_rgba(10,4,22,0.35)]">
                <Sparkles className="h-5 w-5" strokeWidth={2.8} />
              </span>
              <h2 className="font-display text-2xl font-extrabold">The rest of the pack</h2>
            </div>
            <ul className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3">
              {restShown.map((player, idx) => (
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
                  className="flex items-center gap-2 rounded-[1.1rem_1.4rem_1.15rem_1.5rem/1.35rem_1.05rem_1.5rem_1.2rem] border-2 border-[#fff4dc]/45 bg-[#241a4e]/75 p-2 text-[#fff7e8] shadow-[0_3px_0_rgba(10,4,22,0.28)]"
                >
                  <span className="flex h-8 w-10 shrink-0 -rotate-2 items-center justify-center rounded-[0.6rem_0.8rem_0.55rem_0.85rem/0.75rem_0.55rem_0.85rem_0.65rem] border-2 border-[#2b1947] bg-[#fde047] font-mono text-xs font-bold text-[#2b1947]">
                    #{player.rank}
                  </span>
                  <Avatar
                    seed={player.avatarSeed}
                    name={player.name}
                    size={34}
                    connected={player.connected}
                  />
                  <span className="min-w-0 flex-1 truncate font-display text-base font-extrabold">
                    {player.name}
                  </span>
                  <span className="shrink-0 font-mono text-xs font-bold text-[#fde047]">
                    {player.score}
                  </span>
                </motion.li>
              ))}
            </ul>
            {ended.stats.totalPlayers > podium.length + restShown.length ? (
              <p className="mt-3 text-center font-display text-sm font-bold text-[#fff4dc]/75">
                Showing the top {podium.length + restShown.length} of {ended.stats.totalPlayers}{" "}
                players.
              </p>
            ) : null}
          </section>
        ) : null}

        <footer className="mt-7 flex flex-wrap items-center justify-center gap-3 pb-2">
          {isPodiumPhase ? (
            <div className="flex items-center gap-2 font-display text-sm font-bold text-[#fff4dc]/85">
              <LottieSlot name="loading-dots" size={30} />
              Waiting for the host to wrap up…
            </div>
          ) : null}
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
        </footer>
      </div>
    </main>
  );
}
