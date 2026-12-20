"use client";

import { motion } from "motion/react";
import { Pause } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { useReducedMotionPreference } from "@/lib/motion";

export function PausedOverlay({ remainingMs }: { remainingMs?: number }) {
  const reduced = useReducedMotionPreference();

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="Game paused"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: reduced ? 0.12 : 0.2 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/80 px-5"
    >
      <motion.div
        initial={reduced ? undefined : { scale: 0.85, rotate: -1.5, y: 12 }}
        animate={{ scale: 1, rotate: 0, y: 0 }}
        transition={{ type: "spring", stiffness: 420, damping: 24 }}
        className="w-full max-w-md rounded-3xl border-4 border-ink bg-sun p-6 text-center text-ink"
        style={{ boxShadow: "8px 8px 0px var(--ink)" }}
      >
        <Badge tone="hot-pink" tilt={-2}>
          Paused
        </Badge>
        <div className="mt-4 flex justify-center">
          <span
            className="flex h-16 w-16 items-center justify-center rounded-2xl border-[3.5px] border-ink bg-paper"
            style={{ boxShadow: "4px 4px 0px var(--ink)" }}
          >
            <Pause className="h-8 w-8" strokeWidth={3} />
          </span>
        </div>
        <h1 className="mt-4 font-display text-4xl leading-none">Catch your breath!</h1>
        <p className="mt-2 text-base font-extrabold text-ink/80">
          The host stepped away — the clock&apos;s frozen. Hang tight, we&apos;ll pick right back up
          where we left off.
        </p>
        {typeof remainingMs === "number" ? (
          <p className="mt-4 inline-block rounded-full border-[3px] border-ink bg-paper px-3.5 py-1 font-mono text-sm font-bold">
            {Math.ceil(remainingMs / 1000)}s left on the clock
          </p>
        ) : null}
      </motion.div>
    </motion.div>
  );
}
