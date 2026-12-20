"use client";

import { useEffect } from "react";
import NumberFlow from "@number-flow/react";
import { LayoutGroup, motion } from "motion/react";
import { Users } from "lucide-react";
import type { PlayerSummary } from "@quizblast/shared";
import { SPRING_BOUNCY, useReducedMotionPreference } from "@/lib/motion";
import { sound } from "@/lib/sound";
import { useRoomStore } from "@/lib/store";
import { cn } from "@/lib/cn";
import { ScoreboardRow } from "@/components/game/ScoreboardRow";
import { LottieSlot } from "@/components/fx/LottieSlot";
import { Badge } from "@/components/ui/Badge";

export function PlayerLeaderboardScreen() {
  const reduced = useReducedMotionPreference();
  const leaderboard = useRoomStore((s) => s.leaderboard);
  const players = useRoomStore((s) => s.players);
  const you = useRoomStore((s) => s.you);
  const playerId = useRoomStore((s) => s.playerId);
  const lastResult = useRoomStore((s) => s.lastResult);
  const currentQuestion = useRoomStore((s) => s.currentQuestion);
  const quizTitle = useRoomStore((s) => s.quizTitle);

  const rows = leaderboard?.top ?? players;
  const topShown = rows.slice(0, 5);
  const myRow = rows.find((p) => p.id === playerId);
  const youSummary: PlayerSummary | null =
    myRow ??
    (you
      ? {
          id: you.playerId,
          name: you.name,
          avatarSeed: you.avatarSeed,
          score: leaderboard?.you?.score ?? you.score,
          streak: leaderboard?.you?.streak ?? you.streak,
          connected: true,
          rank: leaderboard?.you?.rank ?? you.rank,
          previousRank: leaderboard?.you?.previousRank ?? you.previousRank,
        }
      : null);

  const youRank = leaderboard?.you?.rank ?? you?.rank ?? youSummary?.rank ?? 0;
  const prevRank = leaderboard?.you?.previousRank ?? youSummary?.previousRank;
  const youScore = leaderboard?.you?.score ?? you?.score ?? youSummary?.score ?? 0;
  const delta = typeof prevRank === "number" && youRank > 0 ? prevRank - youRank : 0;
  const youInTop = Boolean(youSummary && topShown.some((p) => p.id === youSummary.id));
  const questionIndex = lastResult?.questionIndex ?? currentQuestion?.index;
  const totalQuestions = currentQuestion?.total;

  useEffect(() => {
    if (delta !== 0) {
      sound.play("rank-swap", 0.65);
    }
  }, [delta]);

  return (
    <main className="flex min-h-dvh flex-col bg-ink px-4 py-5 pb-10 text-paper sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <Badge tone="sun" tilt={-2}>
          Leaderboard
        </Badge>
        {quizTitle ? (
          <span className="font-mono text-[11px] font-bold tracking-wider text-paper/65 uppercase">
            {quizTitle}
          </span>
        ) : null}
      </header>

      <div className="mt-3">
        <h1 className="font-display text-4xl leading-none tracking-tight sm:text-5xl">
          The board just shifted!
        </h1>
        <p className="mt-1.5 text-sm font-bold text-paper/75">
          {typeof questionIndex === "number"
            ? `After question ${questionIndex + 1}${totalQuestions ? ` of ${totalQuestions}` : ""}`
            : "Live standings"}
        </p>
      </div>

      {youSummary ? (
        <motion.div
          initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.88, rotate: -1.5, y: 10 }}
          animate={{ opacity: 1, scale: 1, rotate: 0, y: 0 }}
          transition={reduced ? { duration: 0.14 } : SPRING_BOUNCY}
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-4 border-ink bg-paper p-3.5 text-ink"
          style={{ boxShadow: "5px 5px 0px var(--hot-pink)" }}
        >
          <div className="min-w-0">
            <p className="font-display text-xl leading-none">
              {delta > 0
                ? `Up ${delta} ${delta === 1 ? "spot" : "spots"}!`
                : delta < 0
                  ? `Down ${Math.abs(delta)} — bounce back!`
                  : youRank === 1
                    ? "Still wearing the crown!"
                    : `Holding steady at #${youRank}`}
            </p>
            <p className="mt-1 text-xs font-extrabold text-ink/70">
              {delta > 0
                ? "The climb is real. Keep that thumb warm."
                : delta < 0
                  ? "One speedy answer flips it right back."
                  : "Next question is your chance to climb."}
            </p>
          </div>
          <div
            className={cn(
              "shrink-0 rounded-xl border-[3px] border-ink px-3 py-1.5 text-right font-mono",
              delta > 0 ? "bg-correct" : delta < 0 ? "bg-wrong text-paper" : "bg-sun",
            )}
          >
            <span className="block text-lg leading-none font-bold">#{youRank}</span>
            <span className="text-xs font-bold">
              <NumberFlow value={youScore} /> pts
            </span>
          </div>
        </motion.div>
      ) : null}

      <section className="mt-5 flex-1 space-y-2.5">
        {topShown.length === 0 ? (
          <div className="rounded-2xl border-4 border-dashed border-paper/40 p-8 text-center font-display text-2xl">
            Waiting for the leaderboard to load…
          </div>
        ) : (
          <LayoutGroup id="player-leaderboard">
            {topShown.map((player) => (
              <ScoreboardRow
                key={player.id}
                playerId={player.id}
                rank={player.rank}
                previousRank={player.previousRank}
                name={player.name}
                avatarSeed={player.avatarSeed}
                score={player.score}
                streak={player.streak}
                isYou={player.id === playerId}
                connected={player.connected}
                layoutIdPrefix="player-lb"
              />
            ))}

            {!youInTop && youSummary ? (
              <>
                <div className="flex items-center gap-2 py-1 text-xs font-extrabold text-paper/55 uppercase">
                  <Users className="h-3.5 w-3.5" strokeWidth={2.75} />
                  Your spot
                </div>
                <ScoreboardRow
                  key={youSummary.id}
                  playerId={youSummary.id}
                  rank={youRank || youSummary.rank}
                  previousRank={prevRank}
                  name={youSummary.name}
                  avatarSeed={youSummary.avatarSeed}
                  score={youScore}
                  streak={leaderboard?.you?.streak ?? youSummary.streak}
                  isYou
                  connected={youSummary.connected}
                  layoutIdPrefix="player-lb"
                />
              </>
            ) : null}
          </LayoutGroup>
        )}
      </section>

      <footer className="mt-5 flex items-center justify-center gap-2 text-sm font-extrabold text-paper/80">
        <LottieSlot name="loading-dots" size={30} />
        Waiting for the next question…
      </footer>
    </main>
  );
}
