"use client";

import { useEffect, useState } from "react";
import NumberFlow from "@number-flow/react";
import { AnimatePresence, motion } from "motion/react";
import { Eye, Wifi, WifiOff } from "lucide-react";
import { formatRoomCode } from "@quizblast/shared";
import { LottieSlot } from "@/components/fx/LottieSlot";
import { Badge } from "@/components/ui/Badge";
import { cn } from "@/lib/cn";
import { useReducedMotionPreference } from "@/lib/motion";

const WATCH_TIPS = [
  "No buzzer for you — sit back and enjoy the panic.",
  "Watch the live bars fill up as answers roll in.",
  "Someone always picks the funniest wrong answer. Find them.",
  "The leaderboard flips fast — keep one eye on the crown.",
  "Rooting for chaos is a valid spectator strategy.",
];

export function SpectatorLobby({
  code,
  quizTitle,
  playersCount,
  spectatorCount,
  connected,
}: {
  code: string;
  quizTitle: string;
  playersCount: number;
  spectatorCount: number;
  connected: boolean;
}) {
  const reduced = useReducedMotionPreference();
  const [tipIndex, setTipIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setTipIndex((idx) => (idx + 1) % WATCH_TIPS.length);
    }, 3600);
    return () => clearInterval(interval);
  }, []);

  return (
    <main className="relative flex min-h-screen flex-col overflow-hidden bg-ink px-5 py-5 text-paper sm:px-6">
      <header className="relative z-10 flex flex-wrap items-center justify-between gap-2">
        <Badge tone="hot-pink" tilt={-2}>
          <Eye className="h-3.5 w-3.5" strokeWidth={2.75} />
          Spectating · {formatRoomCode(code)}
        </Badge>
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border-[3px] border-ink px-3 py-1 font-mono text-[11px] font-bold uppercase",
            connected ? "bg-lime text-ink" : "bg-wrong text-paper",
          )}
        >
          {connected ? (
            <Wifi className="h-3.5 w-3.5" strokeWidth={3} />
          ) : (
            <WifiOff className="h-3.5 w-3.5" strokeWidth={3} />
          )}
          {connected ? "Tuned In" : "Reconnecting…"}
        </span>
      </header>

      <section className="relative z-10 mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center py-6 text-center">
        <motion.div
          initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.65, rotate: -6 }}
          animate={{ opacity: 1, scale: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 420, damping: 22 }}
          className="inline-flex items-center gap-2 rounded-full border-[3.5px] border-ink bg-sun px-4 py-1.5 font-display text-sm tracking-wider text-ink uppercase"
          style={{ boxShadow: "4px 4px 0px var(--hot-pink)" }}
        >
          <Eye className="h-4 w-4" strokeWidth={3} />
          Front Row Seat
        </motion.div>

        <h1 className="mt-4 font-display text-5xl leading-none tracking-tight sm:text-6xl">
          Watching live!
        </h1>
        <p className="mt-2 font-mono text-xs font-bold tracking-[0.2em] text-sun uppercase">
          {quizTitle}
        </p>
        <p className="mt-3 max-w-sm text-base font-extrabold text-paper/80">
          You&apos;ll see every question, the live answer bars, and the leaderboard shuffle — just
          no buzzer in your hand.
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border-[3px] border-ink bg-paper px-3.5 py-1 font-mono text-sm font-bold text-ink">
            <NumberFlow value={playersCount} />
            <span className="text-xs uppercase">playing</span>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border-[3px] border-ink bg-sky px-3.5 py-1 font-mono text-sm font-bold text-ink">
            <Eye className="h-4 w-4" strokeWidth={2.75} />
            <NumberFlow value={spectatorCount} />
            <span className="text-xs uppercase">watching</span>
          </span>
        </div>

        <div className="mt-6">
          <LottieSlot name="waiting-lobby" size={104} />
        </div>

        <div
          className="mt-3 flex min-h-24 w-full items-center justify-center rounded-2xl border-[3px] border-paper/60 bg-paper/10 px-4 py-3"
          aria-live="polite"
        >
          <AnimatePresence mode="wait">
            <motion.p
              key={tipIndex}
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: -10 }}
              transition={
                reduced ? { duration: 0.15 } : { type: "spring", stiffness: 360, damping: 24 }
              }
              className="text-base font-extrabold text-paper md:text-lg"
            >
              {WATCH_TIPS[tipIndex]}
            </motion.p>
          </AnimatePresence>
        </div>

        {!connected ? (
          <div
            role="status"
            className="mt-4 rounded-2xl border-[3px] border-ink bg-wrong px-4 py-2.5 text-sm font-bold text-paper"
          >
            Signal dipped — reconnecting your front-row seat.
          </div>
        ) : null}
      </section>
    </main>
  );
}
