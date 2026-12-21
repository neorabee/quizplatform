"use client";

import { useMemo } from "react";
import { createAvatar } from "@dicebear/core";
import { bottts, funEmoji, thumbs } from "@dicebear/collection";
import { motion } from "motion/react";
import { cn } from "@/lib/cn";
import { SPRING_BOUNCY, useReducedMotionPreference } from "@/lib/motion";

export type AvatarStyleKey = "fun-emoji" | "bottts" | "thumbs";

const BG_PALETTE = ["ff8fc4", "fde047", "bef264", "7dd3fc", "fdba74", "c4b5fd"];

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
    const bg = BG_PALETTE[hashSeed(seed) % BG_PALETTE.length] ?? "fde047";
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
              rotate: [0, -9, 9, -5, 5, -3],
              scale: selected ? 1.08 : 1,
            }
          : {
              rotate: selected && !reduced ? -3 : 0,
              scale: selected ? 1.05 : 1,
            }
      }
      transition={SPRING_BOUNCY}
      style={{ width: size, height: size }}
      className={cn(
        "relative inline-flex shrink-0 overflow-hidden rounded-[1.1rem_1.4rem_1.05rem_1.45rem/1.35rem_1.05rem_1.45rem_1.15rem] border-[2.5px] border-[#fff4dc] bg-[#1a1238] shadow-[3px_4px_0_rgba(10,4,22,0.42)]",
        selected &&
          "border-[#fde047] shadow-[3px_4px_0_rgba(10,4,22,0.42),0_0_0_3px_rgba(253,224,71,0.45)]",
        !connected && "opacity-45 grayscale",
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
          title="Offline - reconnecting"
          className="absolute right-0.5 bottom-0.5 h-3 w-3 rounded-full border border-[#fff4dc] bg-[#ff4d6d]"
        />
      ) : null}
    </motion.div>
  );
}
