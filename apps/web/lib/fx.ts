"use client";

import confetti from "canvas-confetti";
import { isReducedMotionPreferred } from "./motion";

const PARTY_COLORS = ["#FF3D81", "#FFD400", "#B6F23A", "#22D3EE", "#7B3FF2", "#FF7A1A"];

export function fireConfettiBurst(origin: { x?: number; y?: number } = { x: 0.5, y: 0.65 }): void {
  if (typeof window === "undefined" || isReducedMotionPreferred()) {
    return;
  }

  void confetti({
    particleCount: 65,
    spread: 75,
    startVelocity: 42,
    scalar: 1.1,
    ticks: 180,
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
    particleCount: 55,
    spread: 60,
    startVelocity: 52,
    scalar: 1.15,
    colors: PARTY_COLORS,
    disableForReducedMotion: true,
  };

  void confetti({
    ...shared,
    angle: 60,
    origin: { x: 0.04, y: 0.78 },
  });

  void confetti({
    ...shared,
    angle: 120,
    origin: { x: 0.96, y: 0.78 },
  });
}
