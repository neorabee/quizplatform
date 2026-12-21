"use client";

import { Check } from "lucide-react";
import { motion } from "motion/react";
import { AnswerShapeIcon } from "@/components/fx/FloatingShapes";
import { cn } from "@/lib/cn";
import { SPRING_BOUNCY, useReducedMotionPreference } from "@/lib/motion";

export type AnswerTileIndex = 0 | 1 | 2 | 3;

const TILE_META: Record<
  AnswerTileIndex,
  {
    shape: "triangle" | "diamond" | "circle" | "square";
    tileClass: string;
    name: string;
  }
> = {
  0: { shape: "triangle", tileClass: "answer-tile-0", name: "Triangle" },
  1: { shape: "diamond", tileClass: "answer-tile-1", name: "Diamond" },
  2: { shape: "circle", tileClass: "answer-tile-2", name: "Circle" },
  3: { shape: "square", tileClass: "answer-tile-3", name: "Square" },
};

export type AnswerRevealState = "idle" | "correct" | "wrong";

export interface AnswerTileProps {
  index: number;
  label?: string;
  selected?: boolean;
  lockedOther?: boolean;
  multiSelect?: boolean;
  reveal?: AnswerRevealState;
  countBadge?: number;
  disabled?: boolean;
  compact?: boolean;
  onSelect?: () => void;
  className?: string;
}

export function AnswerTile({
  index,
  label,
  selected = false,
  lockedOther = false,
  multiSelect = false,
  reveal = "idle",
  countBadge,
  disabled = false,
  compact = false,
  onSelect,
  className,
}: AnswerTileProps) {
  const reduced = useReducedMotionPreference();
  const safeIndex = (((index % 4) + 4) % 4) as AnswerTileIndex;
  const meta = TILE_META[safeIndex];
  const interactive = Boolean(onSelect) && !disabled && reveal === "idle";

  return (
    <motion.button
      type="button"
      disabled={!interactive}
      onClick={onSelect}
      aria-pressed={selected}
      aria-label={label ? `${meta.name}: ${label}` : `Option ${meta.name}`}
      animate={
        reveal === "correct"
          ? reduced
            ? { opacity: 1 }
            : { scale: [1, 1.045, 1], y: -3, rotate: -0.6 }
          : reveal === "wrong"
            ? { opacity: 0.34, scale: reduced ? 1 : 0.96, rotate: 0 }
            : lockedOther
              ? { opacity: 0.34, scale: reduced ? 1 : 0.96, rotate: 0 }
              : selected
                ? { opacity: 1, scale: reduced ? 1 : 1.03, rotate: reduced ? 0 : -0.8 }
                : { opacity: 1, scale: 1, rotate: 0 }
      }
      whileHover={interactive && !reduced ? { scale: 1.025, y: -3, rotate: -0.6 } : undefined}
      whileTap={
        interactive ? (reduced ? { opacity: 0.86 } : { scale: 0.97, rotate: 0 }) : undefined
      }
      transition={
        reveal === "correct" ? SPRING_BOUNCY : { type: "spring", stiffness: 380, damping: 26 }
      }
      className={cn(
        "answer-tile group relative flex w-full select-none items-center gap-3.5 text-left backdrop-blur-md sm:gap-4",
        "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-200",
        compact ? "min-h-18 px-4 py-3 sm:px-5" : "min-h-24 px-5 py-4 md:min-h-28 md:px-6 md:py-5",
        meta.tileClass,
        selected && "answer-tile-selected",
        reveal === "correct" && "answer-tile-correct",
        interactive ? "cursor-pointer" : "cursor-default",
        className,
      )}
    >
      <span
        className={cn(
          "flex shrink-0 -rotate-2 items-center justify-center rounded-[1rem_1.25rem_0.95rem_1.3rem/1.2rem_0.95rem_1.3rem_1.05rem] border-2 border-[#fff4dc]/85 bg-[#fff4dc]/20 text-[#fffdf7] shadow-[2px_3px_0_rgba(30,8,40,0.32)] transition-transform duration-300 group-hover:rotate-2 group-hover:scale-105",
          compact ? "p-2" : "p-2 md:p-2.5",
        )}
      >
        <AnswerShapeIcon
          shape={meta.shape}
          className={compact ? "h-6 w-6" : "h-8 w-8 md:h-10 md:w-10"}
        />
      </span>

      {label ? (
        <span
          className={cn(
            "flex-1 font-display leading-tight font-extrabold break-words",
            compact ? "text-xl md:text-2xl" : "text-2xl md:text-4xl",
          )}
        >
          {label}
        </span>
      ) : (
        <span className="sr-only">{meta.name}</span>
      )}

      {multiSelect ? (
        <span
          aria-hidden="true"
          className={cn(
            "flex h-9 w-9 shrink-0 rotate-2 items-center justify-center rounded-[0.8rem_1rem_0.75rem_1.05rem/1rem_0.75rem_1.05rem_0.85rem] border-[2.5px] transition-colors duration-200",
            selected
              ? "border-[#2b1947] bg-[#fde047] text-[#2a1637] shadow-[3px_3px_0_rgba(30,8,40,0.32)]"
              : "border-[#fff4dc]/70 bg-[rgba(20,10,40,0.25)] text-transparent",
          )}
        >
          <Check className="h-5 w-5" strokeWidth={3.25} />
        </span>
      ) : null}

      {reveal === "correct" ? (
        <span className="flex h-10 w-10 shrink-0 -rotate-3 items-center justify-center rounded-full border-2 border-[#24143f] bg-[#fde047] text-[#24143f] shadow-[3px_3px_0_rgba(6,40,30,0.4)]">
          <Check className="h-5 w-5" strokeWidth={3.5} />
        </span>
      ) : null}

      {typeof countBadge === "number" ? (
        <span className="rounded-[0.8rem_1rem_0.75rem_1.05rem/1rem_0.75rem_1.05rem_0.85rem] border-2 border-[#2b1947] bg-[#fff4dc] px-2.5 py-0.5 font-mono text-base font-bold text-[#24143f] shadow-[2px_3px_0_rgba(30,8,40,0.32)]">
          {countBadge}
        </span>
      ) : null}
    </motion.button>
  );
}
