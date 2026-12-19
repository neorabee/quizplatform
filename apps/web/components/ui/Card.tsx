"use client";

import { motion, type HTMLMotionProps } from "motion/react";
import { cn } from "@/lib/cn";
import { SPRING_BOUNCY, useReducedMotionPreference } from "@/lib/motion";

export type CardTone =
  "paper" | "sun" | "hot-pink" | "lime" | "sky" | "violet" | "tangerine" | "ink";

const TONE_CLASSES: Record<CardTone, string> = {
  paper: "bg-paper text-ink",
  sun: "bg-sun text-ink",
  "hot-pink": "bg-hot-pink text-paper",
  lime: "bg-lime text-ink",
  sky: "bg-sky text-ink",
  violet: "bg-violet text-paper",
  tangerine: "bg-tangerine text-ink",
  ink: "bg-ink text-paper",
};

export interface CardProps extends HTMLMotionProps<"div"> {
  tone?: CardTone;
  tilt?: -2 | -1 | 0 | 1 | 2;
  radius?: "none" | "md" | "xl";
  interactive?: boolean;
}

export function Card({
  tone = "paper",
  tilt = 0,
  radius = "xl",
  interactive = false,
  className,
  children,
  ...props
}: CardProps) {
  const reduced = useReducedMotionPreference();

  const radiusClass =
    radius === "none" ? "rounded-none" : radius === "md" ? "rounded-lg" : "rounded-2xl";

  return (
    <motion.div
      initial={false}
      animate={{ rotate: reduced ? 0 : tilt }}
      whileHover={
        interactive && !reduced
          ? {
              rotate: 0,
              y: -3,
            }
          : undefined
      }
      whileTap={
        interactive && !reduced
          ? {
              rotate: 0,
              x: 3,
              y: 3,
            }
          : undefined
      }
      transition={SPRING_BOUNCY}
      style={{
        boxShadow: tone === "ink" ? "6px 6px 0px var(--sun)" : "6px 6px 0px var(--ink)",
      }}
      className={cn(
        "border-4 border-ink p-5 md:p-6",
        TONE_CLASSES[tone],
        radiusClass,
        interactive && "cursor-pointer",
        className,
      )}
      {...props}
    >
      {children}
    </motion.div>
  );
}
