"use client";

import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useReducedMotionPreference } from "@/lib/motion";
import { useRoomStore } from "@/lib/store";

const IMAGES = {
  sunsetPeaks: "/assets/img/quiz/sunset-peaks.webp",
  mistyForest: "/assets/img/quiz/misty-forest.webp",
  goldenForest: "/assets/img/quiz/golden-forest.webp",
  duskRidge: "/assets/img/quiz/dusk-ridge.webp",
  neonShards: "/assets/img/quiz/neon-shards.webp",
  prismCubes: "/assets/img/quiz/prism-cubes.webp",
  glassFolds: "/assets/img/quiz/glass-folds.webp",
  crimsonBlocks: "/assets/img/quiz/crimson-blocks.webp",
  midnightBlocks: "/assets/img/quiz/midnight-blocks.webp",
} as const;

const QUESTION_BACKDROPS = [
  IMAGES.goldenForest,
  IMAGES.mistyForest,
  IMAGES.midnightBlocks,
  IMAGES.prismCubes,
];

function resolveBackdrop(pathname: string, phase: string | null, questionIndex: number): string {
  if (pathname === "/") return IMAGES.neonShards;
  if (pathname.startsWith("/join")) return IMAGES.glassFolds;
  if (pathname.startsWith("/_design") || pathname.startsWith("/%5Fdesign")) {
    return IMAGES.neonShards;
  }
  if (pathname.startsWith("/host/new") || pathname.startsWith("/host/library")) {
    return IMAGES.goldenForest;
  }
  if (pathname.startsWith("/browse") || pathname.startsWith("/history")) {
    return IMAGES.midnightBlocks;
  }

  const inRoom =
    pathname.startsWith("/host/") ||
    pathname.startsWith("/play/") ||
    pathname.startsWith("/spectate/");
  if (inRoom) {
    switch (phase) {
      case "COUNTDOWN":
        return IMAGES.crimsonBlocks;
      case "QUESTION_ACTIVE":
        return QUESTION_BACKDROPS[Math.abs(questionIndex) % QUESTION_BACKDROPS.length]!;
      case "QUESTION_RESULT":
        return IMAGES.duskRidge;
      case "LEADERBOARD":
        return IMAGES.prismCubes;
      case "PODIUM":
      case "ENDED":
        return IMAGES.sunsetPeaks;
      case "LOBBY":
      default:
        return IMAGES.glassFolds;
    }
  }
  return IMAGES.duskRidge;
}

export function DynamicBackdrop() {
  const pathname = usePathname() ?? "/";
  const phase = useRoomStore((s) => s.phase);
  const questionIndex = useRoomStore((s) => s.currentQuestion?.index ?? 0);
  const reduced = useReducedMotionPreference();
  const src = resolveBackdrop(pathname, phase ?? null, questionIndex);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-20 overflow-hidden bg-void"
    >
      <AnimatePresence initial={false} mode="sync">
        <motion.div
          key={src}
          initial={{ opacity: reduced ? 1 : 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduced ? 0.01 : 0.7, ease: "easeOut" }}
          className="absolute inset-0"
        >
          <div
            className="absolute inset-0 bg-cover bg-center"
            style={{
              backgroundImage: `url(${src})`,
              filter: "saturate(1.15) brightness(0.62)",
            }}
          />
          {/* Darkened veil keeps foreground doodles and bubbles crisp */}
          <div
            className="absolute inset-0"
            style={{
              background:
                "radial-gradient(110% 85% at 50% 35%, rgba(7,4,18,0.28) 0%, rgba(6,4,15,0.66) 58%, rgba(5,3,12,0.9) 100%), linear-gradient(180deg, rgba(6,4,15,0.34) 0%, rgba(6,4,15,0.1) 40%, rgba(6,4,15,0.44) 100%)",
            }}
          />
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
