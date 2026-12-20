"use client";

import { motion } from "motion/react";
import { LottieSlot } from "@/components/fx/LottieSlot";
import { cn } from "@/lib/cn";
import { useReducedMotionPreference } from "@/lib/motion";

export interface TimerBarProps {
  remainingMs: number;
  totalMs: number;
  showClockSlot?: boolean;
  className?: string;
}

export function TimerBar({
  remainingMs,
  totalMs,
  showClockSlot = false,
  className,
}: TimerBarProps) {
  const reduced = useReducedMotionPreference();
  const safeTotal = Math.max(1, totalMs);
  const clamped = Math.max(0, Math.min(safeTotal, remainingMs));
  const ratio = clamped / safeTotal;
  const secondsLeft = Math.ceil(clamped / 1000);
  const isUrgent = clamped > 0 && clamped <= 5000;

  const fillClass = ratio > 0.5 ? "bg-sun" : ratio > 0.25 ? "bg-tangerine" : "bg-wrong";

  return (
    <motion.div
      animate={
        isUrgent && !reduced
          ? {
              x: [0, -2, 2, -2, 2, 0],
            }
          : { x: 0 }
      }
      transition={{
        duration: 0.35,
        repeat: isUrgent && !reduced ? Infinity : 0,
      }}
      className={cn("flex w-full items-center gap-3 md:gap-4", className)}
    >
      {showClockSlot ? <LottieSlot name="clock-tick" size={44} /> : null}

      <div
        style={{ boxShadow: "5px 5px 0px var(--ink)" }}
        className="relative h-7 flex-1 overflow-hidden rounded-full border-4 border-ink bg-paper md:h-9"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={Math.round(safeTotal / 1000)}
        aria-valuenow={secondsLeft}
        aria-valuetext={`${secondsLeft} seconds remaining`}
        aria-label={`${secondsLeft} seconds remaining`}
      >
        <div
          style={{
            transform: `scaleX(${ratio})`,
            transformOrigin: "left center",
          }}
          className={cn(
            "h-full w-full transition-colors duration-300 will-change-transform",
            fillClass,
          )}
        />
      </div>

      <motion.div
        key={secondsLeft}
        initial={isUrgent && !reduced ? { scale: 1.25 } : false}
        animate={{ scale: 1 }}
        transition={{ type: "spring", stiffness: 460, damping: 20 }}
        style={{ boxShadow: "4px 4px 0px var(--ink)" }}
        className={cn(
          "flex min-w-16 items-center justify-center rounded-xl border-4 border-ink px-3 py-1.5 font-mono text-xl font-extrabold md:min-w-20 md:text-2xl",
          isUrgent ? "bg-wrong text-paper" : "bg-sun text-ink",
        )}
      >
        {secondsLeft}s
      </motion.div>
    </motion.div>
  );
}
