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
  "Keep your thumb loose - answers lock the second you tap.",
  "Faster fingers stack more points. Up to 1000 a pop.",
  "Three in a row starts a streak bonus. Don't blink.",
  "Got a friend with a phone? Wave them over - the room's still open.",
  "Wrong answer? Shake it off - the next one's yours.",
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
    <main className="relative flex min-h-screen flex-col overflow-hidden px-5 py-5 text-[#ece4fb] sm:px-6">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            "radial-gradient(95% 75% at 50% 40%, rgba(14,116,144,0.26) 0%, transparent 68%)",
        }}
      />
      <header className="relative z-10 flex flex-wrap items-center justify-between gap-2">
        <Badge tone="sun" tilt={-2}>
          Room {formatRoomCode(code)}
        </Badge>
        <span
          className={cn(
            "inline-flex -rotate-1 items-center gap-1.5 rounded-[0.9rem_1.2rem_0.85rem_1.25rem/1.15rem_0.85rem_1.25rem_0.95rem] border-2 border-[#8b5cf6]/60 px-3 py-1 font-display text-sm font-extrabold shadow-[0_2px_0_rgba(3,2,8,0.5)]",
            connected ? "bg-[#1b1238]/90 text-[#dbeafe]" : "bg-[#26102a]/90 text-[#ffe1e8]",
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
          className="inline-flex -rotate-2 items-center justify-center rounded-[1.1rem_1.5rem_1.2rem_1.6rem/1.4rem_1.1rem_1.6rem_1.2rem] border-[2.5px] border-[#8b5cf6]/60 bg-[#1b1238]/90 px-5 py-1.5 font-display text-lg font-extrabold text-[#e6dcfb] shadow-[0_2px_0_rgba(3,2,8,0.5)]"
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

        <h1
          className="mt-4 max-w-sm font-display text-5xl leading-none font-extrabold break-words text-[#ece4fb] sm:text-6xl"
          style={{ textShadow: "5px 6px 0 rgba(10, 4, 22, 0.45)" }}
        >
          {name}
        </h1>
        <p className="mt-3 font-display text-lg font-bold text-[#ece4fb]/90">
          Waiting for the host to hit go…
        </p>
        <p className="mt-1 font-display text-base font-extrabold text-[#a78bfa]">{quizTitle}</p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <span className="paper-card inline-flex -rotate-1 items-center gap-1.5 px-3.5 py-1 font-mono text-sm font-bold">
            <NumberFlow value={playersCount} />
            <span className="font-display text-sm font-extrabold">in the room</span>
          </span>
          <span className="rotate-1 rounded-[0.9rem_1.2rem_0.85rem_1.25rem/1.15rem_0.85rem_1.25rem_0.95rem] border-2 border-[#8b5cf6]/60 bg-[#26102a]/90 px-3.5 py-1 font-mono text-sm font-bold text-[#ffe1e8] shadow-[0_2px_0_rgba(3,2,8,0.5)]">
            {formatRoomCode(code)}
          </span>
        </div>

        <div className="mt-7 w-full">
          <LottieSlot name="waiting-lobby" size={104} />
        </div>

        <div className="mt-3 flex min-h-24 w-full items-center justify-center" aria-live="polite">
          <AnimatePresence mode="wait">
            <motion.p
              key={tipIndex}
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: 12, rotate: -2 }}
              animate={{ opacity: 1, y: 0, rotate: 1 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: -10 }}
              transition={
                reduced ? { duration: 0.15 } : { type: "spring", stiffness: 360, damping: 24 }
              }
              className="paper-card flex min-h-24 w-full items-center justify-center px-5 py-4 text-center font-display text-lg font-extrabold md:text-xl"
            >
              {LOBBY_TIPS[tipIndex]}
            </motion.p>
          </AnimatePresence>
        </div>

        {!connected ? (
          <div
            role="status"
            className="mt-4 rounded-[1.1rem_1.4rem_1.05rem_1.45rem/1.35rem_1.05rem_1.45rem_1.15rem] border-[2.5px] border-[#8b5cf6]/60 bg-[#26102a]/90 px-4 py-2.5 font-display text-sm font-extrabold text-[#ffe1e8] shadow-[0_2px_0_rgba(3,2,8,0.5)]"
          >
            Signal dipped - hanging tight until you&apos;re back in.
          </div>
        ) : null}
      </section>
    </main>
  );
}
