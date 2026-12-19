"use client";

import { useMemo } from "react";
import { createAvatar } from "@dicebear/core";
import { bottts, funEmoji, thumbs } from "@dicebear/collection";
import { motion } from "motion/react";
import { cn } from "@/lib/cn";
import { SPRING_BOUNCY, useReducedMotionPreference } from "@/lib/motion";

export type AvatarStyleKey = "fun-emoji" | "bottts" | "thumbs";

const BG_PALETTE = ["ff3d81", "ffd400", "b6f23a", "22d3ee", "ff7a1a", "fff3dc"];

function hashSeed(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = (h * 31 + seed.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

function parseSeed(rawSeed: string): { style: AvatarStyleKey; seed: string } {
  const parts = rawSeed.split(":");
  if (
    parts.length >= 2 &&
    (parts[0] === "fun-emoji" || parts[0] === "bottts" || parts[0] === "thumbs")
  ) {
    return {
      style: parts[0],
      seed: parts.slice(1).join(":") || "player",
    };
  }
  const styles: AvatarStyleKey[] = ["fun-emoji", "bottts", "thumbs"];
  const picked = styles[hashSeed(rawSeed) % styles.length] ?? "fun-emoji";
  return { style: picked, seed: rawSeed || "player" };
}

export interface AvatarProps {
  seed: string;
  name?: string;
  size?: number;
  connected?: boolean;
  selected?: boolean;
  wiggle?: boolean;
  className?: string;
}

export function Avatar({
  seed,
  name,
  size = 56,
  connected = true,
  selected = false,
  wiggle = false,
  className,
}: AvatarProps) {
  const reduced = useReducedMotionPreference();

  const dataUri = useMemo(() => {
    const parsed = parseSeed(seed);
    const bg = BG_PALETTE[hashSeed(seed) % BG_PALETTE.length] ?? "ffd400";
    if (parsed.style === "bottts") {
      return createAvatar(bottts, {
        seed: parsed.seed,
        backgroundColor: [bg],
      }).toDataUri();
    }
    if (parsed.style === "thumbs") {
      return createAvatar(thumbs, {
        seed: parsed.seed,
        backgroundColor: [bg],
      }).toDataUri();
    }
    return createAvatar(funEmoji, {
      seed: parsed.seed,
      backgroundColor: [bg],
    }).toDataUri();
  }, [seed]);

  return (
    <motion.div
      animate={
        wiggle && !reduced
          ? {
              rotate: [0, -8, 8, -5, 5, 0],
              scale: selected ? 1.08 : 1,
            }
          : {
              rotate: 0,
              scale: selected ? 1.06 : 1,
            }
      }
      transition={SPRING_BOUNCY}
      style={{
        width: size,
        height: size,
        boxShadow: selected ? "5px 5px 0px var(--hot-pink)" : "4px 4px 0px var(--ink)",
      }}
      className={cn(
        "relative inline-flex shrink-0 overflow-hidden rounded-2xl border-[3.5px] border-ink bg-paper",
        !connected && "opacity-50 grayscale",
        selected && "ring-3 ring-sun",
        className,
      )}
    >
      <img
        src={dataUri}
        alt={name ? `${name} avatar` : "Player avatar"}
        className="h-full w-full object-cover"
      />
      {!connected ? (
        <span
          title="Offline — reconnecting"
          className="absolute right-0.5 bottom-0.5 h-3 w-3 rounded-full border-2 border-ink bg-wrong"
        />
      ) : null}
    </motion.div>
  );
}
