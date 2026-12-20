"use client";

import { useEffect, useState } from "react";
import NumberFlow from "@number-flow/react";
import { motion } from "motion/react";
import { Check, X } from "lucide-react";
import { fireConfettiBurst } from "@/lib/fx";
import { SPRING_BOUNCY, useReducedMotionPreference } from "@/lib/motion";
import { sound } from "@/lib/sound";
import { useRoomStore } from "@/lib/store";
import { cn } from "@/lib/cn";
import { LottieSlot } from "@/components/fx/LottieSlot";
import { Badge } from "@/components/ui/Badge";

export function PlayerResultScreen() {
  const reduced = useReducedMotionPreference();
  const lastResult = useRoomStore((s) => s.lastResult);
  const question = useRoomStore((s) => s.currentQuestion);
  const you = useRoomStore((s) => s.you);
  const quizTitle = useRoomStore((s) => s.quizTitle);

  const my = lastResult?.you;
  const answered = Boolean(my && my.choice.length > 0);
  const isCorrect = Boolean(my?.correct);
  const points = my?.pointsGained ?? 0;
  const streak = my?.streak ?? 0;
  const totalScore = my?.totalScore ?? you?.score ?? 0;
  const questionIndex = lastResult?.questionIndex ?? question?.index ?? 0;
  const totalQuestions = question?.total ?? Math.max(1, questionIndex + 1);
  const correctIndices = lastResult?.correct ?? [];
  const correctAnswerText = (question?.options ?? [])
    .filter((_, idx) => correctIndices.includes(idx))
    .join(" · ");

  const [displayPoints, setDisplayPoints] = useState(reduced ? points : 0);

  useEffect(() => {
    if (reduced) {
      setDisplayPoints(points);
      return;
    }
    setDisplayPoints(0);
    const timer = setTimeout(() => setDisplayPoints(points), 150);
    return () => clearTimeout(timer);
  }, [points, reduced, questionIndex]);

  const effectKey = `${questionIndex}-${isCorrect ? "c" : "w"}`;
  useEffect(() => {
    sound.play(isCorrect ? "correct" : "wrong", 0.75);
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (isCorrect && points > 0 && !reduced) {
      timer = setTimeout(() => {
        fireConfettiBurst({ x: 0.5, y: 0.55 });
      }, 220);
    }
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [effectKey, reduced, isCorrect, points]);

  const finalBg = isCorrect ? "#22C55E" : "#FF3B3B";

  return (
    <motion.main
      key={effectKey}
      initial={{ backgroundColor: reduced ? finalBg : "#FFF3DC", opacity: 0 }}
      animate={{ backgroundColor: finalBg, opacity: 1 }}
      transition={{ duration: reduced ? 0.14 : 0.3, ease: "easeOut" }}
      className={cn(
        "flex min-h-dvh flex-col items-center justify-between px-5 py-6 text-center",
        isCorrect ? "text-ink" : "text-paper",
      )}
    >
      <p role="status" aria-live="polite" className="sr-only">
        {isCorrect
          ? `Correct! Plus ${points} points. Total score ${totalScore}.`
          : `Wrong answer. 0 points this round. Total score ${totalScore}.`}
      </p>

      <header className="flex w-full flex-wrap items-center justify-between gap-2">
        <Badge tone="paper" tilt={-2}>
          Question {questionIndex + 1} of {totalQuestions}
        </Badge>
        {quizTitle ? (
          <span className="font-mono text-[11px] font-bold tracking-wider uppercase opacity-80">
            {quizTitle}
          </span>
        ) : null}
      </header>

      <section className="flex w-full max-w-md flex-1 flex-col items-center justify-center py-4">
        <motion.div
          initial={reduced ? { opacity: 0 } : { scale: 0.45, rotate: -8, opacity: 0 }}
          animate={{ scale: 1, rotate: 0, opacity: 1 }}
          transition={reduced ? { duration: 0.15 } : SPRING_BOUNCY}
          className="-my-2"
        >
          <LottieSlot
            name={isCorrect ? "check-correct" : "cross-wrong"}
            size={132}
            loop={false}
            label={isCorrect ? "Correct" : "Wrong"}
          />
        </motion.div>

        <h1 className="mt-2 font-display text-5xl leading-none tracking-tight sm:text-6xl">
          {isCorrect ? "Nailed it!" : "Ouch. Next one."}
        </h1>
        <p className="mt-2 max-w-xs text-base font-extrabold opacity-90">
          {isCorrect
            ? "Lightning quick — points banked."
            : answered
              ? "Shake it off. The next one's yours."
              : "No lock-in this round — grab the next one."}
        </p>

        <div className="mt-4 flex flex-col items-center">
          {isCorrect || points > 0 ? (
            <>
              <div className="font-mono text-5xl font-bold tracking-tight sm:text-6xl">
                +<NumberFlow value={displayPoints} />
              </div>
              <span className="mt-1 font-display text-sm tracking-[0.2em] uppercase opacity-80">
                points banked
              </span>
            </>
          ) : (
            <span className="rounded-full border-[3px] border-paper/70 px-4 py-1.5 font-mono text-lg font-bold">
              0 pts this round
            </span>
          )}
        </div>

        {isCorrect && streak >= 2 ? (
          <motion.div
            initial={reduced ? { opacity: 0 } : { scale: 0.2, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={reduced ? { duration: 0.14 } : SPRING_BOUNCY}
            className="mt-3 inline-flex items-center gap-2 rounded-full border-[3px] border-ink bg-tangerine px-3.5 py-1.5 text-ink"
            style={{ boxShadow: "4px 4px 0px var(--ink)" }}
          >
            <LottieSlot name="fire-streak" size={34} />
            <span className="font-display text-lg tracking-wide">Streak ×{streak}</span>
          </motion.div>
        ) : isCorrect ? (
          <p className="mt-3 text-sm font-extrabold opacity-85">
            Streak started — keep the fire warm.
          </p>
        ) : null}

        {correctAnswerText ? (
          <div
            className="mt-5 w-full rounded-2xl border-4 border-ink bg-paper px-4 py-3 text-ink"
            style={{ boxShadow: "5px 5px 0px var(--ink)" }}
          >
            <p className="font-mono text-[10px] font-bold tracking-[0.2em] uppercase opacity-70">
              Correct answer
            </p>
            <p className="mt-1 flex items-center justify-center gap-2 font-display text-xl leading-tight">
              {isCorrect ? (
                <Check className="h-5 w-5 text-correct" strokeWidth={3} />
              ) : (
                <X className="h-5 w-5 text-wrong" strokeWidth={3} />
              )}
              {correctAnswerText}
            </p>
          </div>
        ) : null}

        <p className="mt-4 font-mono text-sm font-bold">
          Total score: <NumberFlow value={totalScore} />
        </p>
      </section>

      <footer className="flex w-full flex-col items-center gap-2">
        <div className="flex items-center gap-2 text-sm font-extrabold opacity-85">
          <LottieSlot name="loading-dots" size={30} />
          Waiting for the host to call the next move…
        </div>
      </footer>
    </motion.main>
  );
}
