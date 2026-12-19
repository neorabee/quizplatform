"use client";

import { motion } from "motion/react";
import { useReducedMotionPreference } from "@/lib/motion";
import { cn } from "@/lib/cn";

export function AnswerShapeIcon({
  shape,
  className,
}: {
  shape: "triangle" | "diamond" | "circle" | "square";
  className?: string;
}) {
  switch (shape) {
    case "triangle":
      return (
        <svg viewBox="0 0 40 40" className={cn("h-8 w-8", className)} aria-hidden="true">
          <polygon
            points="20,4 36,34 4,34"
            fill="currentColor"
            stroke="var(--ink)"
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "diamond":
      return (
        <svg viewBox="0 0 40 40" className={cn("h-8 w-8", className)} aria-hidden="true">
          <polygon
            points="20,3 37,20 20,37 3,20"
            fill="currentColor"
            stroke="var(--ink)"
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "circle":
      return (
        <svg viewBox="0 0 40 40" className={cn("h-8 w-8", className)} aria-hidden="true">
          <circle
            cx="20"
            cy="20"
            r="15"
            fill="currentColor"
            stroke="var(--ink)"
            strokeWidth="3.5"
          />
        </svg>
      );
    case "square":
      return (
        <svg viewBox="0 0 40 40" className={cn("h-8 w-8", className)} aria-hidden="true">
          <rect
            x="6"
            y="6"
            width="28"
            height="28"
            fill="currentColor"
            stroke="var(--ink)"
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
        </svg>
      );
  }
}

const FLOATING_SHAPES = [
  {
    shape: "triangle" as const,
    color: "text-hot-pink",
    pos: "top-12 left-[6%]",
    rot: -12,
    dur: 6.5,
  },
  { shape: "diamond" as const, color: "text-sky", pos: "top-20 right-[8%]", rot: 14, dur: 7.4 },
  { shape: "circle" as const, color: "text-sun", pos: "bottom-20 left-[9%]", rot: 6, dur: 8.2 },
  { shape: "square" as const, color: "text-lime", pos: "bottom-16 right-[7%]", rot: -10, dur: 7.0 },
];

export function FloatingShapes({ className }: { className?: string }) {
  const reduced = useReducedMotionPreference();

  return (
    <div
      aria-hidden="true"
      className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}
    >
      {FLOATING_SHAPES.map((item, idx) => (
        <motion.div
          key={item.shape}
          className={cn("absolute opacity-85", item.pos, item.color)}
          initial={{ rotate: item.rot, y: 0 }}
          animate={
            reduced
              ? { rotate: item.rot, y: 0 }
              : {
                  y: [0, idx % 2 === 0 ? -14 : 14, 0],
                  rotate: [item.rot, item.rot + (idx % 2 === 0 ? 8 : -8), item.rot],
                }
          }
          transition={{
            duration: item.dur,
            repeat: Infinity,
            ease: "easeInOut",
          }}
        >
          <AnswerShapeIcon shape={item.shape} className="h-12 w-12 md:h-16 md:w-16" />
        </motion.div>
      ))}
    </div>
  );
}
