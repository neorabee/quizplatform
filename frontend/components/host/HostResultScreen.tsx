"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { BarChart3 } from "lucide-react";
import { SPRING_BOUNCY, useReducedMotionPreference } from "@/lib/motion";
import { sound } from "@/lib/sound";
import { useRoomStore } from "@/lib/store";
import { cn } from "@/lib/cn";
import { AnswerTile } from "@/components/game/AnswerTile";
import { QuestionBubble, bubbleToneFor } from "@/components/game/QuestionBubble";
import { Badge } from "@/components/ui/Badge";
import { FlipReveal } from "@/components/fx/FlipReveal";
import { Sparkle } from "@/components/fx/Doodles";

const BAR_COLORS = ["bar-option-0", "bar-option-1", "bar-option-2", "bar-option-3"];

const TILE_LABELS = ["A", "B", "C", "D"];

export function HostResultScreen() {
  const reduced = useReducedMotionPreference();
  const question = useRoomStore((s) => s.currentQuestion);
  const lastResult = useRoomStore((s) => s.lastResult);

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

  const correctAnswerText = question.options.filter((_, idx) => correctSet.has(idx)).join(" · ");

  return (
    <main className="flex min-h-dvh flex-col px-4 pt-4 pb-28 text-[#ece4fb] sm:px-6 md:px-8 md:pt-6 md:pb-24 xl:px-12">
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
        <p className="paper-card rotate-[1deg] px-3 py-0.5 font-mono text-xs font-bold">
          {totalAnswers} {totalAnswers === 1 ? "answer" : "answers"} locked in
        </p>
      </header>

      <section className="flex flex-1 flex-col justify-center gap-5 py-5 md:gap-6">
        <div className="mx-auto w-full max-w-5xl text-center">
          <QuestionBubble tone={bubbleToneFor(questionIndex)} className="mx-auto w-full max-w-4xl">
            <h1 className="text-center font-display text-2xl leading-tight font-extrabold break-words text-[#ece4fb] sm:text-3xl md:text-4xl">
              {question.text}
            </h1>
          </QuestionBubble>

          <AnimatePresence mode="wait">
            {revealed ? (
              <FlipReveal
                key="revealed"
                className="paper-card inline-flex items-center gap-2 px-5 py-2 font-display text-xl font-extrabold md:text-2xl"
                style={{
                  background: "#12213f",
                  borderColor: "#60a5fa",
                }}
              >
                <Sparkle className="h-5 w-5" color="#93c5fd" />
                Right answer: {correctAnswerText}
              </FlipReveal>
            ) : (
              <motion.p
                key="drumroll"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="inline-flex items-center gap-2 font-display text-xl font-extrabold text-[#ece4fb]/85 md:text-2xl"
              >
                <span className="inline-flex gap-1">
                  <span className="h-2.5 w-2.5 animate-bounce rounded-full bg-[#1b1238]/90 [animation-delay:-0.2s]" />
                  <span className="h-2.5 w-2.5 animate-bounce rounded-full bg-[#26102a]/90 [animation-delay:-0.1s]" />
                  <span className="h-2.5 w-2.5 animate-bounce rounded-full bg-[#101a33]/90" />
                </span>
                Drumroll please…
              </motion.p>
            )}
          </AnimatePresence>
        </div>

        <div className="mx-auto grid w-full max-w-6xl gap-6 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)]">
          <div className="grid content-center gap-4 md:grid-cols-2 md:gap-5">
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

          <section className="paper-card flex flex-col p-4 md:p-5" aria-label="Answer distribution">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 -rotate-3 items-center justify-center rounded-[0.65rem_0.85rem_0.6rem_0.9rem/0.8rem_0.6rem_0.9rem_0.7rem] border-2 border-[#8b5cf6]/60 bg-[#1b1238]/90 text-[#e6dcfb] shadow-[0_2px_0_rgba(3,2,8,0.5)]">
                <BarChart3 className="h-4 w-4" strokeWidth={3} />
              </span>
              <h2 className="font-display text-xl font-extrabold text-[#e6dcfb]">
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
                        "mb-1.5 rounded-[0.7rem_0.9rem_0.65rem_0.95rem/0.85rem_0.65rem_0.95rem_0.75rem] border-2 border-[#8b5cf6]/60 px-2 py-0.5 font-mono text-xs font-bold shadow-[0_2px_0_rgba(3,2,8,0.5)]",
                        isCorrect
                          ? "bg-[#101a33]/90 text-[#dbeafe]"
                          : "bg-[#26102a]/90 text-[#e6dcfb]",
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
                          "absolute inset-0 rounded-t-[1rem_1.3rem_0.4rem_0.4rem] border-2 border-b-0 border-[#8b5cf6]/60",
                          BAR_COLORS[idx % BAR_COLORS.length],
                        )}
                      />
                    </div>
                    <span
                      className={cn(
                        "mt-2 flex h-8 w-8 -rotate-2 items-center justify-center rounded-[0.6rem_0.8rem_0.55rem_0.85rem/0.75rem_0.55rem_0.85rem_0.65rem] border-2 border-[#8b5cf6]/60 font-display text-sm font-extrabold shadow-[0_2px_0_rgba(3,2,8,0.5)]",
                        isCorrect
                          ? "bg-[#101a33]/90 text-[#dbeafe]"
                          : "bg-[#26102a]/90 text-[#e6dcfb]",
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
    </main>
  );
}
