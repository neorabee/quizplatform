"use client";

import { useEffect, useState } from "react";
import type { Transition } from "motion/react";

export const SPRING_BOUNCY: Transition = {
  type: "spring",
  stiffness: 420,
  damping: 22,
};

export const SPRING_SNAPPY: Transition = {
  type: "spring",
  stiffness: 480,
  damping: 28,
};

export const SPRING_GENTLE: Transition = {
  type: "spring",
  stiffness: 320,
  damping: 26,
};

/** Heavier release for physical controls: quick squash, short settle. */
export const SPRING_WEIGHTED: Transition = {
  type: "spring",
  stiffness: 520,
  damping: 26,
  mass: 0.75,
};

export const REDUCED_FADE: Transition = {
  duration: 0.16,
  ease: "easeOut",
};

export function isReducedMotionPreferred(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function useReducedMotionPreference(): boolean {
  const [reduced, setReduced] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);

    const onChange = (event: MediaQueryListEvent) => {
      setReduced(event.matches);
    };

    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  return reduced;
}
