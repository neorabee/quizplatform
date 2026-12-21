"use client";

import { useEffect } from "react";
import { motion, useMotionValue, useSpring, useTransform, type MotionValue } from "motion/react";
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
            stroke="rgba(255,255,255,0.35)"
            strokeWidth="2"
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
            stroke="rgba(255,255,255,0.35)"
            strokeWidth="2"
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
            stroke="rgba(255,255,255,0.35)"
            strokeWidth="2"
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
            stroke="rgba(255,255,255,0.35)"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
      );
  }
}

const FLOATING_SHAPES = [
  {
    shape: "triangle" as const,
    color: "text-[#ff86c8]",
    glow: "rgba(10, 4, 22, 0.45)",
    pos: "top-32 left-[5%]",
    rot: -14,
    dur: 6.5,
    depth: 22,
  },
  {
    shape: "diamond" as const,
    color: "text-[#7dd3fc]",
    glow: "rgba(10, 4, 22, 0.45)",
    pos: "top-36 right-[6%]",
    rot: 12,
    dur: 7.4,
    depth: -28,
  },
  {
    shape: "circle" as const,
    color: "text-[#fde047]",
    glow: "rgba(10, 4, 22, 0.45)",
    pos: "bottom-28 left-[8%]",
    rot: 6,
    dur: 8.2,
    depth: 30,
  },
  {
    shape: "square" as const,
    color: "text-[#bef264]",
    glow: "rgba(10, 4, 22, 0.45)",
    pos: "bottom-24 right-[7%]",
    rot: -10,
    dur: 7.0,
    depth: -20,
  },
];

function FloatingShapeItem({
  item,
  idx,
  reduced,
  pointerX,
  pointerY,
}: {
  item: (typeof FLOATING_SHAPES)[number];
  idx: number;
  reduced: boolean;
  pointerX: MotionValue<number>;
  pointerY: MotionValue<number>;
}) {
  const parallaxX = useTransform(pointerX, [-0.5, 0.5], [-item.depth, item.depth]);
  const parallaxY = useTransform(pointerY, [-0.5, 0.5], [-item.depth * 0.7, item.depth * 0.7]);

  return (
    <motion.div
      style={{
        x: reduced ? 0 : parallaxX,
        y: reduced ? 0 : parallaxY,
        filter: `drop-shadow(4px 5px 0 ${item.glow}) drop-shadow(0 0 24px rgba(255, 244, 220, 0.16))`,
      }}
      className={cn("absolute", item.pos, item.color)}
    >
      <motion.div
        initial={{ rotate: item.rot }}
        animate={
          reduced
            ? { rotate: item.rot }
            : {
                y: [0, idx % 2 === 0 ? -16 : 16, 0],
                rotate: [item.rot, item.rot + (idx % 2 === 0 ? 8 : -8), item.rot],
                opacity: [0.65, 0.95, 0.65],
              }
        }
        transition={{
          duration: item.dur,
          repeat: Infinity,
          ease: "easeInOut",
        }}
      >
        <AnswerShapeIcon shape={item.shape} className="h-14 w-14 md:h-20 md:w-20" />
      </motion.div>
    </motion.div>
  );
}

export function FloatingShapes({ className }: { className?: string }) {
  const reduced = useReducedMotionPreference();
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const smoothX = useSpring(pointerX, { stiffness: 120, damping: 24, mass: 0.5 });
  const smoothY = useSpring(pointerY, { stiffness: 120, damping: 24, mass: 0.5 });

  useEffect(() => {
    if (reduced) {
      pointerX.set(0);
      pointerY.set(0);
      return;
    }
    const onMove = (event: PointerEvent) => {
      const nx = event.clientX / Math.max(1, window.innerWidth) - 0.5;
      const ny = event.clientY / Math.max(1, window.innerHeight) - 0.5;
      pointerX.set(nx);
      pointerY.set(ny);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [reduced, pointerX, pointerY]);

  return (
    <div
      aria-hidden="true"
      className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}
    >
      {FLOATING_SHAPES.map((item, idx) => (
        <FloatingShapeItem
          key={item.shape}
          item={item}
          idx={idx}
          reduced={reduced}
          pointerX={smoothX}
          pointerY={smoothY}
        />
      ))}
    </div>
  );
}
