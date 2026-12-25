"use client";

import { LayoutGroup, motion } from "motion/react";
import { Eye } from "lucide-react";
import { SPRING_BOUNCY, useReducedMotionPreference } from "@/lib/motion";
import { useRoomStore } from "@/lib/store";
import { LottieSlot } from "@/components/fx/LottieSlot";
import { ScoreboardRow } from "@/components/game/ScoreboardRow";
import { Badge } from "@/components/ui/Badge";

export function SpectatorLeaderboardScreen() {
  const reduced = useReducedMotionPreference();
  const leaderboard = useRoomStore((s) => s.leaderboard);
  const players = useRoomStore((s) => s.players);
  const currentQuestion = useRoomStore((s) => s.currentQuestion);
  const lastResult = useRoomStore((s) => s.lastResult);
  const quizTitle = useRoomStore((s) => s.quizTitle);

  const rows = leaderboard?.top ?? players;
  const shown = rows.slice(0, 10);
  const hiddenCount = Math.max(0, rows.length - shown.length);
  const questionNumber = lastResult?.questionIndex ?? currentQuestion?.index ?? 0;
  const totalQuestions = currentQuestion?.total ?? Math.max(1, questionNumber + 1);

  return (
    <main className="flex min-h-dvh flex-col px-4 py-5 text-[#ece4fb] sm:px-6 md:px-8 md:py-7 xl:px-12">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="hot-pink" tilt={-2}>
              <Eye className="h-3.5 w-3.5" strokeWidth={2.75} />
              Spectating
            </Badge>
            <Badge tone="sun" tilt={1}>
              Leaderboard
            </Badge>
          </div>
          <h1
            className="mt-3 font-display text-4xl leading-none font-extrabold tracking-tight text-[#ece4fb] md:text-6xl"
            style={{ textShadow: "4px 5px 0 rgba(10, 4, 22, 0.45)" }}
          >
            The standings shuffle!
          </h1>
          <p className="mt-2 font-display text-base font-bold text-[#ece4fb]/85">
            After question {questionNumber + 1} of {totalQuestions}
            {quizTitle ? ` · ${quizTitle}` : ""}
          </p>
        </div>
      </header>

      <motion.section
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={reduced ? { duration: 0.16 } : SPRING_BOUNCY}
        className="mx-auto mt-6 w-full max-w-4xl flex-1 space-y-3.5"
      >
        {shown.length === 0 ? (
          <div className="rounded-[1.6rem_2.1rem_1.8rem_2.3rem/2rem_1.6rem_2.3rem_1.8rem] border-2 border-solid border-[#b9a3f0]/35 p-8 text-center font-display text-2xl font-bold">
            Nobody on the board yet - give it a second.
          </div>
        ) : (
          <LayoutGroup id="spectator-leaderboard">
            {shown.map((player) => (
              <ScoreboardRow
                key={player.id}
                playerId={player.id}
                rank={player.rank}
                previousRank={player.previousRank}
                name={player.name}
                avatarSeed={player.avatarSeed}
                score={player.score}
                streak={player.streak}
                connected={player.connected}
                layoutIdPrefix="spectator-lb"
              />
            ))}
          </LayoutGroup>
        )}
        {hiddenCount > 0 ? (
          <p className="pt-1 text-center font-display text-sm font-bold text-[#ece4fb]/80">
            + {hiddenCount} more {hiddenCount === 1 ? "player" : "players"} climbing the board
          </p>
        ) : null}
      </motion.section>

      <footer className="mt-4 flex items-center justify-center gap-2 font-display text-base font-bold text-[#ece4fb]/85">
        <LottieSlot name="loading-dots" size={30} />
        Waiting for the next question…
      </footer>
    </main>
  );
}
