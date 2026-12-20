"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, BarChart3, Trophy } from "lucide-react";
import { SOCKET_EVENTS } from "@quizblast/shared";
import { SPRING_BOUNCY, useReducedMotionPreference } from "@/lib/motion";
import { getSocketClient } from "@/lib/socket";
import { sound } from "@/lib/sound";
import { useRoomStore } from "@/lib/store";
import { cn } from "@/lib/cn";
import { AnswerTile } from "@/components/game/AnswerTile";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

const BAR_COLORS = [
  "bg-hot-pink text-paper",
  "bg-sky text-ink",
  "bg-sun text-ink",
  "bg-lime text-ink",
];

const TILE_LABELS = ["A", "B", "C", "D"];

export function HostResultScreen() {
  const reduced = useReducedMotionPreference();
  const question = useRoomStore((s) => s.currentQuestion);
  const lastResult = useRoomStore((s) => s.lastResult);
  const settings = useRoomStore((s) => s.settings);

  const questionIndex = lastResult?.questionIndex ?? 0;
  const [revealed, setRevealed] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setRevealed(false);
    sound.play("reveal-drumroll", 0.75);
    timerRef.current = setTimeout(
      () => {
        setRevealed(true);
      },
      reduced ? 220 : 620,
    );
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [questionIndex, reduced]);

  if (!question || !lastResult) {
    return null;
  }

  const correctSet = new Set(lastResult.correct);
  const distribution = question.options.map((_, idx) => lastResult.distribution[idx] ?? 0);
  const maxCount = Math.max(1, ...distribution);
  const totalAnswers = distribution.reduce((sum, n) => sum + n, 0);
  const isLast = questionIndex >= question.total - 1;

  const nextLabel =
    settings?.showLeaderboardEachRound !== false
      ? "Show Leaderboard"
      : isLast
        ? "To the Podium"
        : "Next Question";

  const correctAnswerText = question.options.filter((_, idx) => correctSet.has(idx)).join(" · ");

  return (
    <main className="flex min-h-dvh flex-col bg-paper px-4 py-4 text-ink sm:px-6 md:px-8 md:py-6 xl:px-12">
      <p role="status" aria-live="polite" className="sr-only">
        {revealed ? `Correct answer: ${correctAnswerText}` : "Revealing the answer."}
      </p>

      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <Badge tone="sun" tilt={-2}>
            Question {questionIndex + 1} of {question.total}
          </Badge>
          <AnimatePresence>
            {revealed ? (
              <motion.div
                initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.7, rotate: -3 }}
                animate={{ opacity: 1, scale: 1, rotate: 0 }}
                transition={SPRING_BOUNCY}
              >
                <Badge tone="correct" tilt={2}>
                  Answer Revealed
                </Badge>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
        <p className="font-mono text-xs font-bold tracking-[0.2em] text-ink/60 uppercase">
          {totalAnswers} {totalAnswers === 1 ? "answer" : "answers"} locked in
        </p>
      </header>

      <section className="flex flex-1 flex-col justify-center gap-5 py-5 md:gap-6">
        <div className="mx-auto w-full max-w-5xl text-center">
          <h1 className="font-display text-3xl leading-tight break-words sm:text-4xl md:text-5xl">
            {question.text}
          </h1>
          <AnimatePresence>
            {revealed ? (
              <motion.p
                initial={reduced ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={SPRING_BOUNCY}
                className="mt-3 inline-block rounded-full border-[3px] border-ink bg-correct px-4 py-1.5 font-display text-lg text-ink md:text-xl"
                style={{ boxShadow: "4px 4px 0px var(--ink)" }}
              >
                Right answer: {correctAnswerText}
              </motion.p>
            ) : (
              <motion.p
                key="drumroll"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="mt-3 font-display text-lg tracking-wider text-ink/60 uppercase"
              >
                Drumroll please…
              </motion.p>
            )}
          </AnimatePresence>
        </div>

        <div className="mx-auto grid w-full max-w-6xl gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
          <div className="grid content-center gap-3 md:grid-cols-2 md:gap-4">
            {question.options.map((option, idx) => {
              const isCorrect = correctSet.has(idx);
              return (
                <AnswerTile
                  key={idx}
                  index={idx}
                  label={option}
                  reveal={revealed ? (isCorrect ? "correct" : "wrong") : "idle"}
                  countBadge={revealed ? (distribution[idx] ?? 0) : undefined}
                />
              );
            })}
          </div>

          <section
            className="flex flex-col rounded-2xl border-4 border-ink bg-white p-4"
            style={{ boxShadow: "6px 6px 0px var(--ink)" }}
            aria-label="Answer distribution"
          >
            <div className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5" strokeWidth={2.75} />
              <h2 className="font-display text-lg tracking-wide uppercase">How the room split</h2>
            </div>

            <div className="mt-4 flex flex-1 items-end justify-around gap-2 sm:gap-4">
              {question.options.map((_, idx) => {
                const count = distribution[idx] ?? 0;
                const ratio = count > 0 ? Math.max(0.08, count / maxCount) : 0;
                const isCorrect = correctSet.has(idx);
                return (
                  <div
                    key={idx}
                    className="flex h-44 min-w-0 flex-1 flex-col items-center justify-end sm:h-52"
                  >
                    <span
                      className={cn(
                        "mb-1.5 rounded-full border-2 border-ink px-2 py-0.5 font-mono text-xs font-bold",
                        isCorrect ? "bg-correct text-ink" : "bg-paper text-ink",
                      )}
                    >
                      {count}
                    </span>
                    <div className="relative h-32 w-full max-w-16 sm:h-40">
                      <motion.div
                        initial={{ scaleY: 0 }}
                        animate={{ scaleY: revealed ? ratio : 0 }}
                        transition={
                          reduced
                            ? { duration: 0.18 }
                            : { type: "spring", stiffness: 260, damping: 22, delay: idx * 0.06 }
                        }
                        style={{ transformOrigin: "bottom center" }}
                        className={cn(
                          "absolute inset-0 rounded-t-xl border-[3.5px] border-b-0 border-ink",
                          BAR_COLORS[idx % BAR_COLORS.length],
                        )}
                      />
                    </div>
                    <span
                      className={cn(
                        "mt-1.5 flex h-7 w-7 items-center justify-center rounded-lg border-[2.5px] border-ink font-mono text-xs font-bold",
                        isCorrect ? "bg-correct text-ink" : "bg-paper text-ink",
                      )}
                    >
                      {TILE_LABELS[idx] ?? idx + 1}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </section>

      <footer className="flex flex-wrap items-center justify-end gap-3 pt-1">
        <Button
          variant="primary"
          size="lg"
          onClick={() => {
            sound.play("whoosh", 0.5);
            getSocketClient().emit(SOCKET_EVENTS.HOST_NEXT);
          }}
        >
          {isLast && settings?.showLeaderboardEachRound === false ? (
            <Trophy className="h-5 w-5" strokeWidth={2.75} />
          ) : null}
          {nextLabel}
          <ArrowRight className="h-5 w-5" strokeWidth={3} />
        </Button>
      </footer>
    </main>
  );
}
