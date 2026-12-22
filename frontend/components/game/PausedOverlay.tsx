"use client";

import { motion } from "motion/react";
import { Pause, Play } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { useReducedMotionPreference } from "@/lib/motion";
import { useRoomStore } from "@/lib/store";
import { useDialogFocusTrap } from "@/lib/useDialogFocusTrap";

export function PausedOverlay({
  remainingMs,
  onResume,
}: {
  remainingMs?: number;
  onResume?: () => void;
}) {
  const reduced = useReducedMotionPreference();
  const pauseReason = useRoomStore((s) => s.pauseReason);
  const hostDisconnected = pauseReason === "host_disconnected";
  const dialogRef = useDialogFocusTrap<HTMLDivElement>(true, onResume);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: reduced ? 0.12 : 0.2 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#07040f]/72 px-5 backdrop-blur-md"
    >
      <motion.div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="paused-overlay-title"
        initial={reduced ? undefined : { scale: 0.88, y: 16, rotate: -2 }}
        animate={{ scale: 1, rotate: -0.6, y: 0 }}
        transition={{ type: "spring", stiffness: 360, damping: 24 }}
        className="speech-bubble bubble-violet relative w-full max-w-md px-6 py-8 text-center text-[#fff7e8] md:px-8"
      >
        <span className="tape -top-3 left-1/2 -ml-9 !w-20 !bg-[#fde047]/85" aria-hidden="true" />
        <svg
          aria-hidden="true"
          viewBox="0 0 60 44"
          className="bubble-tail"
          style={{ left: "2.4rem", bottom: "-34px" }}
        >
          <path d="M2 0H58L22 41Z" fill="var(--bubble-tail)" />
          <path
            d="M5 8L22 41L55 8"
            fill="none"
            stroke="var(--bubble-stroke)"
            strokeWidth="5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <div className="relative">
          <Badge tone="paper" tilt={-3}>
            Paused
          </Badge>
          <div className="mt-4 flex justify-center">
            <span className="flex h-16 w-16 -rotate-6 items-center justify-center rounded-[1.2rem_1.55rem_1.15rem_1.6rem/1.5rem_1.15rem_1.6rem_1.25rem] border-[2.5px] border-[#fff4dc] bg-[#fde047] text-[#24143f] shadow-[5px_6px_0_rgba(10,4,22,0.4)]">
              <Pause className="h-8 w-8" strokeWidth={2.8} />
            </span>
          </div>
          <h1
            id="paused-overlay-title"
            className="mt-4 font-display text-4xl leading-none font-extrabold text-[#fff7e8] drop-shadow-[0_3px_0_rgba(40,10,70,0.45)] md:text-5xl"
          >
            {hostDisconnected ? "Host stepped away!" : "Game paused!"}
          </h1>
          <p className="mx-auto mt-3 max-w-sm text-base font-semibold text-[#fff4dc]/90">
            {hostDisconnected
              ? "The clock's frozen while the host gets back. Hang tight - we'll pick right back up where we left off."
              : "Take a breather. The clock's frozen and we'll jump back in the second the host hits resume."}
          </p>
          {typeof remainingMs === "number" ? (
            <p className="paper-card mt-4 inline-block rotate-[1deg] px-4 py-1.5 font-mono text-sm font-bold">
              {Math.ceil(remainingMs / 1000)}s left on the clock
            </p>
          ) : null}
          {onResume ? (
            <div className="mt-6 flex justify-center">
              <Button variant="sun" size="md" onClick={onResume}>
                <Play className="h-5 w-5" strokeWidth={2.9} />
                Resume Game
              </Button>
            </div>
          ) : null}
        </div>
      </motion.div>
    </motion.div>
  );
}
