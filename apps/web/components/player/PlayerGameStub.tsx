"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { ArrowLeft } from "lucide-react";
import type { RoomPhase } from "@quizblast/shared";
import { LottieSlot } from "@/components/fx/LottieSlot";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

/**
 * Temporary interstitial for non-lobby phases during Phase 5.
 * Phase 6 replaces this with the full synced game loop screens.
 */
export function PlayerGameStub({ phase }: { phase: RoomPhase }) {
  const titles: Record<RoomPhase, string> = {
    LOBBY: "Lobby",
    COUNTDOWN: "Get ready…",
    QUESTION_ACTIVE: "Here comes the question!",
    QUESTION_RESULT: "Drumroll…",
    LEADERBOARD: "The board is shifting…",
    PODIUM: "Podium time!",
    ENDED: "That's a wrap!",
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-paper px-5 py-8 text-center">
      <motion.div
        initial={{ opacity: 0, scale: 0.94, rotate: -1 }}
        animate={{ opacity: 1, scale: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 420, damping: 22 }}
        className="w-full max-w-md rounded-3xl border-4 border-ink bg-violet p-6 text-paper"
        style={{ boxShadow: "8px 8px 0px var(--ink)" }}
      >
        <Badge tone="sun" tilt={-2}>
          Game in motion
        </Badge>
        <div className="mt-4 flex justify-center">
          <LottieSlot name="rocket" size={84} />
        </div>
        <h1 className="mt-3 font-display text-4xl leading-none">{titles[phase]}</h1>
        <p className="mt-3 font-bold text-paper/85">
          Keep your eyes on the big screen — the next move is coming right up.
        </p>
        <div className="mt-6 flex justify-center">
          <Link href="/">
            <Button variant="paper" size="sm">
              <ArrowLeft className="h-4 w-4" strokeWidth={2.75} />
              Leave Game
            </Button>
          </Link>
        </div>
      </motion.div>
    </main>
  );
}
