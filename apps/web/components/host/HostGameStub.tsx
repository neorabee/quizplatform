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
 * Phase 6 replaces this with the full host game screens (countdown, question, result, leaderboard, podium).
 */
export function HostGameStub({ phase, code }: { phase: RoomPhase; code: string }) {
  const titles: Record<RoomPhase, string> = {
    LOBBY: "Lobby",
    COUNTDOWN: "Get ready…",
    QUESTION_ACTIVE: "Question live!",
    QUESTION_RESULT: "Drumroll…",
    LEADERBOARD: "Leaderboard shuffle",
    PODIUM: "Podium time!",
    ENDED: "Game over!",
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-paper px-5 py-8 text-center">
      <motion.div
        initial={{ opacity: 0, scale: 0.94, rotate: -1 }}
        animate={{ opacity: 1, scale: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 420, damping: 22 }}
        className="w-full max-w-lg rounded-3xl border-4 border-ink bg-violet p-6 text-paper"
        style={{ boxShadow: "8px 8px 0px var(--ink)" }}
      >
        <Badge tone="sun" tilt={-2}>
          Room {code}
        </Badge>
        <div className="mt-4 flex justify-center">
          <LottieSlot name="rocket" size={88} />
        </div>
        <h1 className="mt-3 font-display text-4xl leading-none">{titles[phase]}</h1>
        <p className="mt-3 font-bold text-paper/85">
          The room is live and ready — full game screens are rolling in right now.
        </p>
        <div className="mt-6 flex justify-center">
          <Link href="/host/library">
            <Button variant="paper" size="sm">
              <ArrowLeft className="h-4 w-4" strokeWidth={2.75} />
              Back to Vault
            </Button>
          </Link>
        </div>
      </motion.div>
    </main>
  );
}
