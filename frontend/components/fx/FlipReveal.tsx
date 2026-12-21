"use client";

import type { CSSProperties, ReactNode } from "react";
import { motion } from "motion/react";
import { useReducedMotionPreference } from "@/lib/motion";

export interface FlipRevealProps {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  delay?: number;
}

/** Vertical flip reveal (rotateX) for answer verdicts and correct-answer callouts. */
export function FlipReveal({ children, className, style, delay = 0 }: FlipRevealProps) {
  const reduced = useReducedMotionPreference();

  return (
    <motion.div
      initial={reduced ? { opacity: 0 } : { opacity: 0, rotateX: -90, y: 10 }}
      animate={{ opacity: 1, rotateX: 0, y: 0 }}
      exit={reduced ? { opacity: 0 } : { opacity: 0, rotateX: 90 }}
      transition={
        reduced
          ? { duration: 0.16, delay }
          : { type: "spring", stiffness: 260, damping: 22, mass: 0.9, delay }
      }
      style={{
        transformPerspective: 1000,
        transformOrigin: "center center",
        backfaceVisibility: "hidden",
        ...style,
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
