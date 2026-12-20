"use client";

import { useEffect, useState } from "react";
import NumberFlow from "@number-flow/react";
import { AnimatePresence, motion } from "motion/react";
import { Wifi, WifiOff } from "lucide-react";
import { formatRoomCode } from "@quizblast/shared";
import { Avatar } from "@/components/game/Avatar";
import { LottieSlot } from "@/components/fx/LottieSlot";
import { Badge } from "@/components/ui/Badge";
import { cn } from "@/lib/cn";
import { useReducedMotionPreference } from "@/lib/motion";

const LOBBY_TIPS = [
  "Keep your thumb loose — answers lock the second you tap.",
  "Faster fingers stack more points. Up to 1000 a pop.",
  "Three in a row starts a streak bonus. Don't blink.",
  "Got a friend with a phone? Wave them over — the room's still open.",
  "Wrong answer? Shake it off — the next one's yours.",
];

export function PlayerLobby({
  code,
  name,
  avatarSeed,
  quizTitle,
  playersCount,
  connected,
}: {
  code: string;
  name: string;
  avatarSeed: string;
  quizTitle: string;
  playersCount: number;
  connected: boolean;
}) {
  const reduced = useReducedMotionPreference();
  const [tipIndex, setTipIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setTipIndex((idx) => (idx + 1) % LOBBY_TIPS.length);
    }, 3600);
    return () => clearInterval(interval);
  }, []);

  return (
    <main className="relative flex min-h-screen flex-col overflow-hidden bg-violet px-5 py-5 text-paper sm:px-6">
      <header className="relative z-10 flex flex-wrap items-center justify-between gap-2">
        <Badge tone="sun" tilt={-2}>
          Room {formatRoomCode(code)}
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
          {connected ? "Connected" : "Reconnecting…"}
        </span>
      </header>

      <section className="relative z-10 mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center py-6 text-center">
        <motion.div
          initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.6, rotate: -8 }}
          animate={{ opacity: 1, scale: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 420, damping: 20 }}
          className="inline-flex items-center justify-center rounded-full border-[3.5px] border-ink bg-sun px-4 py-1.5 font-display text-sm tracking-wider text-ink uppercase"
          style={{ boxShadow: "4px 4px 0px var(--ink)" }}
        >
          You&apos;re in!
        </motion.div>

        <motion.div
          animate={reduced ? undefined : { y: [0, -8, 0] }}
          transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
          className="mt-4"
        >
          <Avatar seed={avatarSeed} name={name} size={92} selected wiggle={!reduced} />
        </motion.div>

        <h1 className="mt-3 max-w-xs font-display text-4xl leading-none break-words sm:text-5xl">
          {name}
        </h1>
        <p className="mt-1.5 text-base font-bold text-paper/80">Waiting for the host to hit go…</p>
        <p className="mt-1 font-mono text-xs font-bold tracking-wide text-sun uppercase">
          {quizTitle}
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border-[3px] border-ink bg-paper px-3.5 py-1 font-mono text-sm font-bold text-ink">
            <NumberFlow value={playersCount} />
            <span className="text-xs uppercase">in the room</span>
          </span>
          <span className="rounded-full border-[3px] border-ink bg-hot-pink px-3.5 py-1 font-mono text-sm font-bold text-paper">
            {formatRoomCode(code)}
          </span>
        </div>

        <div className="mt-7 w-full">
          <LottieSlot name="waiting-lobby" size={104} />
        </div>

        <div
          className="mt-3 flex min-h-24 w-full items-center justify-center rounded-2xl border-[3px] border-paper/70 bg-paper/10 px-4 py-3"
          aria-live="polite"
        >
          <AnimatePresence mode="wait">
            <motion.p
              key={tipIndex}
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: 12, rotate: -1 }}
              animate={{ opacity: 1, y: 0, rotate: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: -10 }}
              transition={
                reduced ? { duration: 0.15 } : { type: "spring", stiffness: 360, damping: 24 }
              }
              className="text-base font-extrabold text-paper md:text-lg"
            >
              {LOBBY_TIPS[tipIndex]}
            </motion.p>
          </AnimatePresence>
        </div>

        {!connected ? (
          <div
            role="status"
            className="mt-4 rounded-2xl border-[3px] border-ink bg-wrong px-4 py-2.5 text-sm font-bold text-paper"
          >
            Signal dipped — hanging tight until you&apos;re back in.
          </div>
        ) : null}
      </section>
    </main>
  );
}
