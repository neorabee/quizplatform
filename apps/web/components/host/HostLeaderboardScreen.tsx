"use client";

import { useEffect, useRef } from "react";
import { LayoutGroup, motion } from "motion/react";
import { ArrowRight, Trophy } from "lucide-react";
import { SOCKET_EVENTS } from "@quizblast/shared";
import { SPRING_BOUNCY, useReducedMotionPreference } from "@/lib/motion";
import { getSocketClient } from "@/lib/socket";
import { sound } from "@/lib/sound";
import { useRoomStore } from "@/lib/store";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ScoreboardRow } from "@/components/game/ScoreboardRow";

export function HostLeaderboardScreen() {
  const reduced = useReducedMotionPreference();
  const leaderboard = useRoomStore((s) => s.leaderboard);
  const players = useRoomStore((s) => s.players);
  const currentQuestion = useRoomStore((s) => s.currentQuestion);
  const lastResult = useRoomStore((s) => s.lastResult);

  const rows = leaderboard?.top ?? players;
  const shown = rows.slice(0, 10);
  const hiddenCount = Math.max(0, rows.length - shown.length);

  const questionNumber = lastResult?.questionIndex ?? currentQuestion?.index ?? 0;
  const totalQuestions = currentQuestion?.total ?? Math.max(1, questionNumber + 1);
  const isLast = questionNumber >= totalQuestions - 1;
  const anyMoved = rows.some(
    (player) => typeof player.previousRank === "number" && player.previousRank !== player.rank,
  );

  const playedKeyRef = useRef<string | null>(null);
  const soundKey = `${questionNumber}:${rows.length}`;
  useEffect(() => {
    if (anyMoved && playedKeyRef.current !== soundKey) {
      playedKeyRef.current = soundKey;
      sound.play("rank-swap", 0.7);
    }
  }, [anyMoved, soundKey]);

  return (
    <main className="flex min-h-dvh flex-col bg-ink px-4 py-5 text-paper sm:px-6 md:px-8 md:py-7 xl:px-12">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Badge tone="sun" tilt={-2}>
            Leaderboard
          </Badge>
          <h1 className="mt-2 font-display text-4xl leading-none tracking-tight md:text-6xl">
            The standings shuffle!
          </h1>
          <p className="mt-1.5 text-base font-bold text-paper/75">
            After question {questionNumber + 1} of {totalQuestions}
            {anyMoved ? " — somebody just got overtaken." : " — no ground given… yet."}
          </p>
        </div>
      </header>

      <motion.section
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={reduced ? { duration: 0.16 } : SPRING_BOUNCY}
        className="mx-auto mt-5 w-full max-w-4xl flex-1 space-y-3 pb-24"
      >
        {shown.length === 0 ? (
          <div className="rounded-2xl border-4 border-dashed border-paper/40 p-8 text-center font-display text-2xl">
            Nobody on the board yet — give it a second.
          </div>
        ) : (
          <LayoutGroup id="host-leaderboard">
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
                layoutIdPrefix="host-lb"
              />
            ))}
          </LayoutGroup>
        )}
        {hiddenCount > 0 ? (
          <p className="pt-1 text-center font-mono text-xs font-bold text-paper/60 uppercase">
            + {hiddenCount} more {hiddenCount === 1 ? "player" : "players"} climbing the board
          </p>
        ) : null}
      </motion.section>

      <div className="fixed right-4 bottom-4 z-30 sm:right-6 md:right-8">
        <Button
          variant="sun"
          size="lg"
          onClick={() => {
            sound.play("whoosh", 0.5);
            getSocketClient().emit(SOCKET_EVENTS.HOST_NEXT);
          }}
        >
          {isLast ? (
            <>
              <Trophy className="h-5 w-5" strokeWidth={2.75} />
              To the Podium
            </>
          ) : (
            <>
              Next Question
              <ArrowRight className="h-5 w-5" strokeWidth={3} />
            </>
          )}
        </Button>
      </div>
    </main>
  );
}
