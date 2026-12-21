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
    <main className="relative flex min-h-screen flex-col overflow-hidden px-5 py-5 text-[#fff7e8] sm:px-6">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            "radial-gradient(95% 75% at 50% 38%, rgba(190,24,93,0.22) 0%, transparent 68%)",
        }}
      />
      <header className="relative z-10 flex flex-wrap items-center justify-between gap-2">
        <Badge tone="hot-pink" tilt={-2}>
          <Eye className="h-3.5 w-3.5" strokeWidth={2.75} />
          Spectating · {formatRoomCode(code)}
        </Badge>
        <span
          className={cn(
            "inline-flex -rotate-1 items-center gap-1.5 rounded-[0.9rem_1.2rem_0.85rem_1.25rem/1.15rem_0.85rem_1.25rem_0.95rem] border-2 border-[#2b1947] px-3 py-1 font-display text-sm font-extrabold shadow-[2px_3px_0_rgba(10,4,22,0.38)]",
            connected ? "bg-[#bef264] text-[#17301c]" : "bg-[#fda4af] text-[#3d0a1c]",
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
          className="inline-flex -rotate-2 items-center gap-2 rounded-[1.1rem_1.5rem_1.2rem_1.6rem/1.4rem_1.1rem_1.6rem_1.2rem] border-[2.5px] border-[#2b1947] bg-[#fde047] px-5 py-1.5 font-display text-base font-extrabold text-[#2a1637] shadow-[3px_4px_0_rgba(10,4,22,0.42)]"
        >
          <Eye className="h-4 w-4" strokeWidth={3} />
          Front Row Seat
        </motion.div>

        <h1
          className="text-gradient mt-5 font-display text-5xl leading-none font-extrabold tracking-tight sm:text-7xl"
          style={{ filter: "drop-shadow(5px 6px 0 #24143f)" }}
        >
          Watching live!
        </h1>
        <p className="mt-3 font-display text-lg font-extrabold text-[#fde047]">{quizTitle}</p>
        <p className="mt-2 max-w-sm font-sans text-base font-bold text-[#fff4dc]/90">
          You&apos;ll see every question, the live answer bars, and the leaderboard shuffle — just
          no buzzer in your hand.
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <span className="paper-card inline-flex -rotate-1 items-center gap-1.5 px-3.5 py-1 font-mono text-sm font-bold">
            <NumberFlow value={playersCount} />
            <span className="font-display text-sm font-extrabold">playing</span>
          </span>
          <span className="rotate-1 rounded-[0.9rem_1.2rem_0.85rem_1.25rem/1.15rem_0.85rem_1.25rem_0.95rem] border-2 border-[#2b1947] bg-[#7dd3fc] px-3.5 py-1 font-mono text-sm font-bold text-[#0c2a44] shadow-[2px_3px_0_rgba(10,4,22,0.38)]">
            <span className="inline-flex items-center gap-1.5">
              <Eye className="h-4 w-4" strokeWidth={2.9} />
              <NumberFlow value={spectatorCount} />
              <span className="font-display text-sm font-extrabold">watching</span>
            </span>
          </span>
        </div>

        <div className="mt-6">
          <LottieSlot name="waiting-lobby" size={104} />
        </div>

        <div className="mt-3 flex min-h-24 w-full items-center justify-center" aria-live="polite">
          <AnimatePresence mode="wait">
            <motion.p
              key={tipIndex}
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: 12, rotate: -2 }}
              animate={{ opacity: 1, y: 0, rotate: -1 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: -10 }}
              transition={
                reduced ? { duration: 0.15 } : { type: "spring", stiffness: 360, damping: 24 }
              }
              className="paper-card flex min-h-24 w-full items-center justify-center px-5 py-4 text-center font-display text-lg font-extrabold md:text-xl"
            >
              {WATCH_TIPS[tipIndex]}
            </motion.p>
          </AnimatePresence>
        </div>

        {!connected ? (
          <div
            role="status"
            className="mt-4 rounded-[1.1rem_1.4rem_1.05rem_1.45rem/1.35rem_1.05rem_1.45rem_1.15rem] border-[2.5px] border-[#2b1947] bg-[#fda4af] px-4 py-2.5 font-display text-sm font-extrabold text-[#3d0a1c] shadow-[3px_4px_0_rgba(10,4,22,0.4)]"
          >
            Signal dipped — reconnecting your front-row seat.
          </div>
        ) : null}
      </section>
    </main>
  );
}
