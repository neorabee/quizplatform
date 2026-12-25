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

  const fillBackground =
    ratio > 0.5
      ? "linear-gradient(90deg, #bfdbfe 0%, #60a5fa 42%, #22d3ee 100%)"
      : ratio > 0.25
        ? "linear-gradient(90deg, #a78bfa 0%, #a78bfa 40%, #f472b6 100%)"
        : "linear-gradient(90deg, #fb7185 0%, #f43f5e 50%, #e11d48 100%)";

  const fillShadow =
    ratio > 0.5
      ? "2px 2px 0 0 rgba(3,2,8,0.5)"
      : ratio > 0.25
        ? "2px 2px 0 0 rgba(3,2,8,0.5)"
        : "2px 2px 0 0 rgba(3,2,8,0.5)";

  return (
    <motion.div
      animate={
        isUrgent && !reduced
          ? {
              rotate: [0, -0.6, 0.6, -0.6, 0.6, 0],
            }
          : { rotate: 0 }
      }
      transition={{
        duration: 0.35,
        repeat: isUrgent && !reduced ? Infinity : 0,
      }}
      className={cn("flex w-full items-center gap-3 md:gap-4", className)}
    >
      {showClockSlot ? <LottieSlot name="clock-tick" size={46} /> : null}

      <div
        className={cn(
          "relative h-8 flex-1 overflow-hidden border-[2.5px] bg-[#1a1238]/85 shadow-[inset_0_3px_8px_rgba(8,3,20,0.55)] backdrop-blur-md md:h-10",
          "rounded-[1.2rem_1.5rem_1.15rem_1.6rem/1.45rem_1.15rem_1.55rem_1.25rem]",
          isUrgent ? "border-[#fda4af]" : "border-[#b9a3f0]/75",
        )}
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
            background: fillBackground,
            boxShadow: fillShadow,
          }}
          className="h-full w-full rounded-[1.1rem] transition-colors duration-300 will-change-transform"
        />
        <div className="pointer-events-none absolute inset-0 rounded-[1.2rem] bg-linear-to-b from-white/25 via-transparent to-black/10 opacity-50" />
      </div>

      <motion.div
        key={secondsLeft}
        initial={isUrgent && !reduced ? { scale: 1.22, rotate: -4 } : false}
        animate={{ scale: 1, rotate: isUrgent ? -2 : 1.5 }}
        transition={{ type: "spring", stiffness: 460, damping: 20 }}
        className={cn(
          "flex min-w-16 items-center justify-center border-[2.5px] px-3 py-1 font-mono text-xl font-bold md:min-w-20 md:text-2xl",
          "rounded-[0.9rem_1.2rem_0.85rem_1.25rem/1.15rem_0.85rem_1.25rem_0.95rem]",
          isUrgent
            ? "border-[#8b5cf6]/60 bg-[#2a0f1e]/90 text-[#ece4fb] shadow-[0_2px_0_rgba(3,2,8,0.5)]"
            : "border-[#8b5cf6]/60 bg-[#26102a]/90 text-[#e6dcfb] shadow-[0_2px_0_rgba(3,2,8,0.5)]",
        )}
      >
        {secondsLeft}s
      </motion.div>
    </motion.div>
  );
}
