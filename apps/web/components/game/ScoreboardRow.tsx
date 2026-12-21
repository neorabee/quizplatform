"use client";

import NumberFlow from "@number-flow/react";
import { motion } from "motion/react";
import { Avatar } from "./Avatar";
import { LottieSlot } from "@/components/fx/LottieSlot";
import { Badge } from "@/components/ui/Badge";
import { cn } from "@/lib/cn";
import { REDUCED_FADE, SPRING_BOUNCY, useReducedMotionPreference } from "@/lib/motion";

export interface ScoreboardRowProps {
  playerId: string;
  rank: number;
  previousRank?: number;
  name: string;
  avatarSeed: string;
  score: number;
  streak?: number;
  isYou?: boolean;
  connected?: boolean;
  layoutIdPrefix?: string;
}

export function ScoreboardRow({
  playerId,
  rank,
  previousRank,
  name,
  avatarSeed,
  score,
  streak = 0,
  isYou = false,
  connected = true,
  layoutIdPrefix = "leaderboard",
}: ScoreboardRowProps) {
  const reduced = useReducedMotionPreference();
  const rankDelta = typeof previousRank === "number" && previousRank > 0 ? previousRank - rank : 0;

  return (
    <motion.div
      layout={!reduced}
      layoutId={reduced ? undefined : `${layoutIdPrefix}-${playerId}`}
      transition={reduced ? REDUCED_FADE : SPRING_BOUNCY}
      className={cn(
        "relative flex items-center gap-3 border-[2.5px] px-4 py-3 backdrop-blur-md transition-colors duration-300 md:gap-4 md:px-5 md:py-3.5",
        "rounded-[1.6rem_2.1rem_1.7rem_2.3rem/2rem_1.6rem_2.2rem_1.8rem]",
        rank === 1
          ? "border-[#fde047] bg-[linear-gradient(100deg,rgba(251,191,36,0.45),rgba(251,146,60,0.24)_50%,rgba(30,18,62,0.78))] text-[#fff7e8] shadow-[0_6px_0_rgba(10,4,22,0.4),0_20px_40px_-18px_rgba(251,191,36,0.5)]"
          : isYou
            ? "border-[#ff9ccb] bg-[linear-gradient(100deg,rgba(255,77,157,0.42),rgba(139,92,246,0.3)_55%,rgba(30,18,62,0.78))] text-[#fff7e8] shadow-[0_6px_0_rgba(10,4,22,0.4),0_20px_40px_-18px_rgba(255,77,157,0.5)]"
            : "border-[#fff4dc]/35 bg-[#1a1238]/78 text-[#fff7e8] shadow-[0_5px_0_rgba(10,4,22,0.35)]",
      )}
    >
      <div className="flex w-11 shrink-0 items-center justify-center">
        {rank === 1 ? (
          <LottieSlot name="crown" size={42} label="1st place" />
        ) : (
          <span className="flex h-10 w-10 -rotate-3 items-center justify-center rounded-[0.8rem_1.05rem_0.75rem_1.1rem/1rem_0.75rem_1.1rem_0.85rem] border-2 border-[#2b1947] bg-[#fff4dc] font-display text-lg font-extrabold text-[#2b1947] shadow-[2px_3px_0_rgba(10,4,22,0.35)]">
            {rank}
          </span>
        )}
      </div>

      <Avatar seed={avatarSeed} name={name} size={48} connected={connected} selected={isYou} />

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="truncate font-display text-xl font-extrabold text-[#fff7e8] md:text-2xl">
            {name}
          </span>
          {isYou ? (
            <Badge tone="sun" tilt={-2}>
              YOU
            </Badge>
          ) : null}
          {!connected ? <Badge tone="paper">OFFLINE</Badge> : null}
        </div>

        {rankDelta !== 0 ? (
          <p
            className={cn(
              "mt-0.5 font-display text-xs font-extrabold",
              rankDelta > 0 ? "text-[#86efac]" : "text-[#fda4af]",
            )}
          >
            {rankDelta > 0
              ? `▲ ${rankDelta} ${isYou ? `· Up ${rankDelta} ${rankDelta === 1 ? "spot" : "spots"}!` : ""}`
              : `▼ ${Math.abs(rankDelta)}`}
          </p>
        ) : null}
      </div>

      {streak >= 2 ? (
        <div className="flex rotate-2 items-center gap-1 rounded-[0.8rem_1.05rem_0.75rem_1.1rem/1rem_0.75rem_1.1rem_0.85rem] border-2 border-[#2b1947] bg-[#fdba74] px-2.5 py-1 text-[#3d1a0d] shadow-[2px_3px_0_rgba(10,4,22,0.32)]">
          <LottieSlot name="fire-streak" size={22} />
          <span className="font-display text-xs font-extrabold">×{streak}</span>
        </div>
      ) : null}

      <div className="shrink-0 rounded-[0.9rem_1.2rem_0.85rem_1.25rem/1.15rem_0.85rem_1.25rem_0.95rem] border-2 border-[#2b1947] bg-[#fff4dc] px-3 py-1 text-right font-mono text-lg font-bold text-[#2b1947] shadow-[2px_3px_0_rgba(10,4,22,0.35)] md:text-xl">
        <NumberFlow value={score} />
      </div>
    </motion.div>
  );
}
