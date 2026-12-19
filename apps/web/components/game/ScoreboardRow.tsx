"use client";

import NumberFlow from "@number-flow/react";
import { motion } from "motion/react";
import { Avatar } from "./Avatar";
import { LottieSlot } from "@/components/fx/LottieSlot";
import { Badge } from "@/components/ui/Badge";
import { cn } from "@/lib/cn";
import { SPRING_BOUNCY, REDUCED_FADE, useReducedMotionPreference } from "@/lib/motion";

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
      style={{
        boxShadow: isYou ? "6px 6px 0px var(--hot-pink)" : "5px 5px 0px var(--ink)",
      }}
      className={cn(
        "flex items-center gap-3 rounded-2xl border-4 border-ink px-4 py-3 md:gap-4 md:px-5 md:py-3.5",
        rank === 1 ? "bg-sun text-ink" : isYou ? "bg-lime text-ink" : "bg-paper text-ink",
      )}
    >
      <div className="flex w-11 shrink-0 items-center justify-center">
        {rank === 1 ? (
          <LottieSlot name="crown" size={40} label="1st place" />
        ) : (
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border-[3px] border-ink bg-ink font-mono text-base font-extrabold text-paper">
            {rank}
          </span>
        )}
      </div>

      <Avatar seed={avatarSeed} name={name} size={46} connected={connected} />

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="truncate font-display text-lg md:text-2xl">{name}</span>
          {isYou ? (
            <Badge tone="hot-pink" tilt={-2}>
              YOU
            </Badge>
          ) : null}
          {!connected ? <Badge tone="paper">OFFLINE</Badge> : null}
        </div>

        {rankDelta !== 0 ? (
          <p
            className={cn(
              "mt-0.5 font-mono text-xs font-extrabold uppercase",
              rankDelta > 0 ? "text-correct" : "text-wrong",
            )}
          >
            {rankDelta > 0
              ? `▲ ${rankDelta} ${isYou ? `· Up ${rankDelta} ${rankDelta === 1 ? "spot" : "spots"}!` : ""}`
              : `▼ ${Math.abs(rankDelta)}`}
          </p>
        ) : null}
      </div>

      {streak >= 2 ? (
        <div className="flex items-center gap-1 rounded-full border-[3px] border-ink bg-tangerine px-2.5 py-1">
          <LottieSlot name="fire-streak" size={22} />
          <span className="font-mono text-xs font-extrabold text-ink">×{streak}</span>
        </div>
      ) : null}

      <div className="shrink-0 text-right font-mono text-xl font-extrabold md:text-2xl">
        <NumberFlow value={score} />
      </div>
    </motion.div>
  );
}
