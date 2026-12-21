"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { BarChart3, Eye } from "lucide-react";
import { SPRING_BOUNCY, useReducedMotionPreference } from "@/lib/motion";
import { sound } from "@/lib/sound";
import { useRoomStore } from "@/lib/store";
import { cn } from "@/lib/cn";
import { Avatar } from "@/components/game/Avatar";
import { AnswerTile } from "@/components/game/AnswerTile";
import { QuestionBubble, bubbleToneFor } from "@/components/game/QuestionBubble";
import { LottieSlot } from "@/components/fx/LottieSlot";
import { Badge } from "@/components/ui/Badge";

const BAR_COLORS = ["bar-option-0", "bar-option-1", "bar-option-2", "bar-option-3"];

const TILE_LABELS = ["A", "B", "C", "D"];

export function SpectatorResultScreen() {
  const reduced = useReducedMotionPreference();
  const question = useRoomStore((s) => s.currentQuestion);
  const lastResult = useRoomStore((s) => s.lastResult);
  const players = useRoomStore((s) => s.players);

  const questionIndex = lastResult?.questionIndex ?? 0;
  const [revealed, setRevealed] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setRevealed(false);
    sound.play("reveal-drumroll", 0.7);
    timerRef.current = setTimeout(
      () => {
        setRevealed(true);
      },
      reduced ? 220 : 600,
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
  const correctAnswerText = question.options.filter((_, idx) => correctSet.has(idx)).join(" · ");

  const playerMap = new Map(players.map((p) => [p.id, p]));
  const topScorers = [...(lastResult.perPlayer ?? [])]
    .filter((row) => row.pointsGained > 0)
    .sort((a, b) => b.pointsGained - a.pointsGained)
    .slice(0, 3);

  return (
    <main className="flex min-h-dvh flex-col px-4 py-4 text-[#fff7e8] sm:px-6 md:px-8 md:py-6 xl:px-12">
      <p role="status" aria-live="polite" className="sr-only">
        {revealed ? `Correct answer: ${correctAnswerText}` : "Revealing the answer."}
      </p>

      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <Badge tone="hot-pink" tilt={-2}>
            <Eye className="h-3.5 w-3.5" strokeWidth={2.75} />
            Spectating
          </Badge>
          <Badge tone="sun">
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
        <p className="paper-card rotate-[1deg] px-3 py-0.5 font-mono text-xs font-bold">
          {totalAnswers} {totalAnswers === 1 ? "answer" : "answers"} locked in
        </p>
      </header>

      <section className="mt-4 flex flex-1 flex-col gap-5">
        <div className="text-center">
          <QuestionBubble
            tone={bubbleToneFor(questionIndex)}
            compact
            className="mx-auto w-full max-w-4xl"
          >
            <h1 className="text-center font-display text-2xl leading-tight font-extrabold break-words text-[#fff7e8] drop-shadow-[0_2px_0_rgba(40,10,70,0.35)] sm:text-3xl md:text-4xl">
              {question.text}
            </h1>
          </QuestionBubble>
          <AnimatePresence mode="wait">
            {revealed ? (
              <motion.p
                key="revealed"
                initial={reduced ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.9, rotate: -2 }}
                animate={{ opacity: 1, y: 0, scale: 1, rotate: -1.2 }}
                transition={SPRING_BOUNCY}
                className="paper-card inline-flex items-center gap-2 px-5 py-2 font-display text-lg font-extrabold md:text-xl"
                style={{
                  background: "linear-gradient(135deg, #a7f3d0 0%, #34d399 100%)",
                  borderColor: "#2b1947",
                }}
              >
                Right answer: {correctAnswerText}
              </motion.p>
            ) : (
              <motion.p
                key="drumroll"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="inline-block font-display text-lg font-extrabold text-[#fff4dc]/85 md:text-xl"
              >
                Drumroll please…
              </motion.p>
            )}
          </AnimatePresence>
        </div>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
          <div className="grid content-start gap-3 md:grid-cols-2">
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

            {topScorers.length > 0 ? (
              <div className="paper-card p-3.5 md:col-span-2">
                <h3 className="font-display text-lg font-extrabold text-[#24143f]">
                  Quickest thinkers
                </h3>
                <ul className="mt-2 flex flex-wrap gap-2.5">
                  {topScorers.map((row) => {
                    const summary = playerMap.get(row.playerId);
                    return (
                      <motion.li
                        key={row.playerId}
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={SPRING_BOUNCY}
                        className="flex rotate-[-1deg] items-center gap-2 rounded-[0.9rem_1.2rem_0.85rem_1.25rem/1.15rem_0.85rem_1.25rem_0.95rem] border-2 border-[#2b1947] bg-[#fffdf7] px-2.5 py-1.5 shadow-[2px_2px_0_rgba(10,4,22,0.28)]"
                      >
                        <Avatar
                          seed={summary?.avatarSeed ?? `fun-emoji:${row.playerId}`}
                          name={summary?.name ?? "Player"}
                          size={30}
                        />
                        <span className="font-display text-sm font-extrabold text-[#24143f]">
                          {summary?.name ?? "Player"}
                        </span>
                        <span className="font-mono text-xs font-bold text-[#047857]">
                          +{row.pointsGained}
                        </span>
                      </motion.li>
                    );
                  })}
                </ul>
              </div>
            ) : null}
          </div>

          <section className="paper-card flex flex-col p-4 md:p-5" aria-label="Answer distribution">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 -rotate-3 items-center justify-center rounded-[0.65rem_0.85rem_0.6rem_0.9rem/0.8rem_0.6rem_0.9rem_0.7rem] border-2 border-[#2b1947] bg-[#fde047] text-[#2b1947] shadow-[2px_2px_0_rgba(10,4,22,0.3)]">
                <BarChart3 className="h-4 w-4" strokeWidth={3} />
              </span>
              <h2 className="font-display text-xl font-extrabold text-[#24143f]">
                How the room split
              </h2>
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
                        "mb-1.5 rounded-[0.7rem_0.9rem_0.65rem_0.95rem/0.85rem_0.65rem_0.95rem_0.75rem] border-2 border-[#2b1947] px-2 py-0.5 font-mono text-xs font-bold shadow-[2px_2px_0_rgba(10,4,22,0.28)]",
                        isCorrect ? "bg-[#34d399] text-[#052e22]" : "bg-[#fff4dc] text-[#2b1947]",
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
                          "absolute inset-0 rounded-t-[1rem_1.3rem_0.4rem_0.4rem] border-2 border-b-0 border-[#2b1947]",
                          BAR_COLORS[idx % BAR_COLORS.length],
                        )}
                      />
                    </div>
                    <span
                      className={cn(
                        "mt-2 flex h-8 w-8 -rotate-2 items-center justify-center rounded-[0.6rem_0.8rem_0.55rem_0.85rem/0.75rem_0.55rem_0.85rem_0.65rem] border-2 border-[#2b1947] font-display text-sm font-extrabold shadow-[2px_2px_0_rgba(10,4,22,0.28)]",
                        isCorrect ? "bg-[#34d399] text-[#052e22]" : "bg-[#fff4dc] text-[#2b1947]",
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

      <footer className="mt-5 flex items-center justify-center gap-2 font-display text-base font-bold text-[#fff4dc]/85">
        <LottieSlot name="loading-dots" size={30} />
        Waiting for the host to keep the chaos rolling…
      </footer>
    </main>
  );
}
