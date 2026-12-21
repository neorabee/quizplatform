"use client";

import confetti from "canvas-confetti";
import { isReducedMotionPreferred } from "./motion";

const PARTY_COLORS = ["#ff4d9d", "#a78bfa", "#38bdf8", "#34d399", "#fbbf24", "#fb923c", "#ffffff"];

export function fireConfettiBurst(origin: { x?: number; y?: number } = { x: 0.5, y: 0.65 }): void {
  if (typeof window === "undefined" || isReducedMotionPreferred()) {
    return;
  }

  void confetti({
    particleCount: 78,
    spread: 78,
    startVelocity: 46,
    scalar: 1.08,
    ticks: 200,
    origin: {
      x: origin.x ?? 0.5,
      y: origin.y ?? 0.65,
    },
    colors: PARTY_COLORS,
    disableForReducedMotion: true,
  });
}

export function fireConfettiCannons(): void {
  if (typeof window === "undefined" || isReducedMotionPreferred()) {
    return;
  }

  const shared = {
    particleCount: 70,
    spread: 64,
    startVelocity: 56,
    scalar: 1.12,
    colors: PARTY_COLORS,
    disableForReducedMotion: true,
  };

  void confetti({
    ...shared,
    angle: 58,
    origin: { x: 0.03, y: 0.82 },
  });

  void confetti({
    ...shared,
    angle: 122,
    origin: { x: 0.97, y: 0.82 },
  });
}
