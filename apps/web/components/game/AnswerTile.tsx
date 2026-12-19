"use client";

import { Check } from "lucide-react";
import { motion } from "motion/react";
import { AnswerShapeIcon } from "@/components/fx/FloatingShapes";
import { cn } from "@/lib/cn";
import { SPRING_BOUNCY, SPRING_SNAPPY, useReducedMotionPreference } from "@/lib/motion";

export type AnswerTileIndex = 0 | 1 | 2 | 3;

const TILE_META: Record<
  AnswerTileIndex,
  {
    shape: "triangle" | "diamond" | "circle" | "square";
    bg: string;
    text: string;
    shapeFill: string;
    name: string;
  }
> = {
  0: {
    shape: "triangle",
    bg: "bg-hot-pink",
    text: "text-paper",
    shapeFill: "text-paper",
    name: "Triangle",
  },
  1: {
    shape: "diamond",
    bg: "bg-sky",
    text: "text-ink",
    shapeFill: "text-paper",
    name: "Diamond",
  },
  2: {
    shape: "circle",
    bg: "bg-sun",
    text: "text-ink",
    shapeFill: "text-paper",
    name: "Circle",
  },
  3: {
    shape: "square",
    bg: "bg-lime",
    text: "text-ink",
    shapeFill: "text-paper",
    name: "Square",
  },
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
            : { scale: [1, 1.04, 1], y: -2 }
          : reveal === "wrong"
            ? { opacity: 0.38, scale: reduced ? 1 : 0.96 }
            : lockedOther
              ? { opacity: 0.42, scale: reduced ? 1 : 0.95 }
              : selected
                ? { opacity: 1, scale: reduced ? 1 : 1.03 }
                : { opacity: 1, scale: 1 }
      }
      whileHover={interactive && !reduced ? { scale: 1.02, y: -2 } : undefined}
      whileTap={
        interactive
          ? reduced
            ? { opacity: 0.9 }
            : {
                x: 4,
                y: 4,
                boxShadow: "2px 2px 0px var(--ink)",
              }
          : undefined
      }
      transition={reveal === "correct" ? SPRING_BOUNCY : SPRING_SNAPPY}
      style={{
        boxShadow:
          reveal === "correct"
            ? "0 0 0 5px var(--correct), 8px 8px 0px var(--ink)"
            : "6px 6px 0px var(--ink)",
      }}
      className={cn(
        "relative flex w-full select-none items-center gap-4 rounded-2xl border-4 border-ink text-left transition-colors",
        "focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-ink",
        compact ? "min-h-18 px-4 py-3" : "min-h-24 px-5 py-4 md:min-h-28 md:px-6 md:py-5",
        meta.bg,
        meta.text,
        interactive ? "cursor-pointer" : "cursor-default",
        selected && "ring-4 ring-ink",
        className,
      )}
    >
      <span
        className={cn(
          "flex shrink-0 items-center justify-center rounded-xl border-[3px] border-ink bg-ink/12 p-2",
          meta.shapeFill,
        )}
      >
        <AnswerShapeIcon
          shape={meta.shape}
          className={compact ? "h-7 w-7" : "h-9 w-9 md:h-11 md:w-11"}
        />
      </span>

      {label ? (
        <span
          className={cn(
            "flex-1 font-display leading-tight break-words",
            compact ? "text-lg md:text-xl" : "text-xl md:text-3xl",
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
            "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-[3px] border-ink",
            selected ? "bg-ink text-lime" : "bg-paper/80 text-transparent",
          )}
        >
          <Check className="h-5 w-5" strokeWidth={3.25} />
        </span>
      ) : null}

      {reveal === "correct" ? (
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-[3px] border-ink bg-correct text-ink">
          <Check className="h-5 w-5" strokeWidth={3.25} />
        </span>
      ) : null}

      {typeof countBadge === "number" ? (
        <span className="rounded-full border-[3px] border-ink bg-paper px-3 py-1 font-mono text-base font-extrabold text-ink">
          {countBadge}
        </span>
      ) : null}
    </motion.button>
  );
}
