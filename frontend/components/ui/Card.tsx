"use client";

import { motion, type HTMLMotionProps } from "motion/react";
import { cn } from "@/lib/cn";
import { SPRING_BOUNCY, useReducedMotionPreference } from "@/lib/motion";

export type CardTone =
  "paper" | "sun" | "hot-pink" | "lime" | "sky" | "violet" | "tangerine" | "ink";

const TONE_CLASSES: Record<CardTone, string> = {
  paper:
    "border-[#fff4dc]/35 bg-[linear-gradient(150deg,rgba(38,25,82,0.92),rgba(14,9,32,0.9))] text-white",
  sun: "border-[#fde047]/70 bg-[linear-gradient(145deg,rgba(251,191,36,0.38),rgba(124,45,18,0.58))] text-white",
  "hot-pink":
    "border-[#ff9ccb]/65 bg-[linear-gradient(145deg,rgba(255,77,157,0.42),rgba(126,34,206,0.32))] text-white",
  lime: "border-[#bef264]/65 bg-[linear-gradient(145deg,rgba(132,204,22,0.36),rgba(13,148,136,0.3))] text-white",
  sky: "border-[#7dd3fc]/65 bg-[linear-gradient(145deg,rgba(56,189,248,0.38),rgba(37,99,235,0.28))] text-white",
  violet:
    "border-[#c4b5fd]/65 bg-[linear-gradient(145deg,rgba(124,58,237,0.6),rgba(76,29,149,0.5))] text-white",
  tangerine:
    "border-[#fdba74]/65 bg-[linear-gradient(145deg,rgba(251,146,60,0.42),rgba(244,63,94,0.28))] text-white",
  ink: "border-[#fff4dc]/55 bg-[#1d123a] text-white",
};

const TONE_SHADOWS: Record<CardTone, string> = {
  paper: "var(--shadow-card)",
  sun: "var(--shadow-glow-amber)",
  "hot-pink": "var(--shadow-glow-pink)",
  lime: "0 7px 0 rgba(10,4,22,0.34), 0 20px 46px -20px rgba(132,204,22,0.45)",
  sky: "var(--shadow-glow-cyan)",
  violet: "var(--shadow-glow-violet)",
  tangerine: "0 7px 0 rgba(10,4,22,0.34), 0 20px 46px -20px rgba(251,146,60,0.48)",
  ink: "var(--shadow-glow-amber)",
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
