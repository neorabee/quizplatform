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
    <main className="flex min-h-dvh flex-col px-4 py-5 pb-10 text-white sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <Badge tone="sun" tilt={-2}>
          Leaderboard
        </Badge>
        {quizTitle ? (
          <span className="font-display text-sm font-bold text-[#fff4dc]/80">{quizTitle}</span>
        ) : null}
      </header>

      <div className="mt-4">
        <h1
          className="font-display text-4xl leading-none font-extrabold tracking-tight text-[#fff7e8] sm:text-5xl md:text-6xl"
          style={{ textShadow: "4px 5px 0 rgba(10, 4, 22, 0.45)" }}
        >
          The board just shifted!
        </h1>
        <p className="mt-2 font-display text-base font-bold text-[#fff4dc]/85">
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
          className="relative mt-5 flex flex-wrap items-center justify-between gap-3 overflow-hidden rounded-[1.8rem_2.3rem_2rem_2.5rem/2.2rem_1.8rem_2.5rem_2rem] border-[2.5px] border-[#fff4dc] bg-[radial-gradient(80%_90%_at_8%_0%,rgba(255,255,255,0.22)_0%,transparent_55%),linear-gradient(120deg,#be185d_0%,#7c3aed_100%)] p-4 text-[#fff7e8] shadow-[0_6px_0_rgba(10,4,22,0.4)] md:p-5"
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-1.5 rounded-[1.4rem_1.9rem_1.6rem_2.1rem/1.8rem_1.4rem_2.1rem_1.6rem] border-2 border-dashed border-white/25"
          />
          <div className="relative min-w-0">
            <p className="font-display text-2xl leading-tight font-extrabold md:text-3xl">
              {delta > 0
                ? `Up ${delta} ${delta === 1 ? "spot" : "spots"}!`
                : delta < 0
                  ? `Down ${Math.abs(delta)} — bounce back!`
                  : youRank === 1
                    ? "Still wearing the crown!"
                    : `Holding steady at #${youRank}`}
            </p>
            <p className="mt-1 font-sans text-sm font-bold text-[#fff4dc]/85">
              {delta > 0
                ? "The climb is real. Keep that thumb warm."
                : delta < 0
                  ? "One speedy answer flips it right back."
                  : "Next question is your chance to climb."}
            </p>
          </div>
          <div
            className={cn(
              "relative shrink-0 rotate-2 rounded-[0.9rem_1.2rem_0.85rem_1.25rem/1.15rem_0.85rem_1.25rem_0.95rem] border-2 border-[#2b1947] px-3.5 py-1.5 text-right font-mono text-[#2b1947] shadow-[3px_3px_0_rgba(10,4,22,0.42)]",
              delta > 0 ? "bg-[#bef264]" : delta < 0 ? "bg-[#fda4af]" : "bg-[#fde047]",
            )}
          >
            <span className="block text-xl leading-none font-bold">#{youRank}</span>
            <span className="text-xs font-bold">
              <NumberFlow value={youScore} /> pts
            </span>
          </div>
        </motion.div>
      ) : null}

      <section className="mt-5 flex-1 space-y-3.5">
        {topShown.length === 0 ? (
          <div className="rounded-[1.6rem_2.1rem_1.8rem_2.3rem/2rem_1.6rem_2.3rem_1.8rem] border-2 border-dashed border-[#fff4dc]/35 p-8 text-center font-display text-2xl font-bold">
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
                <div className="flex items-center gap-2 py-1 font-display text-base font-extrabold text-[#fff4dc]/85">
                  <Users className="h-4 w-4" strokeWidth={2.9} />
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

      <footer className="mt-5 flex items-center justify-center gap-2 font-display text-base font-bold text-[#fff4dc]/85">
        <LottieSlot name="loading-dots" size={30} />
        Waiting for the next question…
      </footer>
    </main>
  );
}
