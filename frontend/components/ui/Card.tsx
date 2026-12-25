"use client";

import { motion, type HTMLMotionProps } from "motion/react";
import { cn } from "@/lib/cn";
import { SPRING_BOUNCY, useReducedMotionPreference } from "@/lib/motion";

export type CardTone =
  "paper" | "sun" | "hot-pink" | "lime" | "sky" | "violet" | "tangerine" | "ink";

const TONE_CLASSES: Record<CardTone, string> = {
  paper: "border-[#a78bfa]/55 bg-[#120b26]/90 text-[#ece4fb]",
  sun: "border-[#a78bfa] bg-[#171030]/95 text-[#ede4ff]",
  "hot-pink": "border-[#ff6fae] bg-[#26102a]/95 text-[#ffe4f1]",
  lime: "border-[#60a5fa] bg-[#101a33]/95 text-[#e2efff]",
  sky: "border-[#60a5fa] bg-[#101a33]/95 text-[#e2efff]",
  violet: "border-[#a78bfa] bg-[#1b1238]/95 text-[#ede4ff]",
  tangerine: "border-[#fb7185] bg-[#2a0f1e]/95 text-[#ffe1e8]",
  ink: "border-[#b9a3f0]/60 bg-[#120b26]/95 text-[#ece4fb]",
};

const TONE_SHADOWS: Record<CardTone, string> = {
  paper: "var(--shadow-card)",
  sun: "var(--shadow-card)",
  "hot-pink": "var(--shadow-card)",
  lime: "var(--shadow-card)",
  sky: "var(--shadow-card)",
  violet: "var(--shadow-card)",
  tangerine: "var(--shadow-card)",
  ink: "var(--shadow-card)",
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
  style,
  ...props
}: CardProps) {
  const reduced = useReducedMotionPreference();

  const radiusClass =
    radius === "none" ? "rounded-none" : radius === "md" ? "rounded-[1.4rem]" : "card-blob-radius";

  return (
    <motion.div
      initial={false}
      animate={{ rotate: reduced ? 0 : tilt }}
      whileHover={
        interactive && !reduced
          ? {
              rotate: 0,
              y: -4,
              scale: 1.012,
            }
          : undefined
      }
      whileTap={
        interactive && !reduced
          ? {
              rotate: 0,
              scale: 0.985,
            }
          : undefined
      }
      transition={SPRING_BOUNCY}
      style={{
        boxShadow: TONE_SHADOWS[tone],
        ...style,
      }}
      className={cn(
        "card-sketch relative border-2 p-5 backdrop-blur-xl md:p-6",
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
