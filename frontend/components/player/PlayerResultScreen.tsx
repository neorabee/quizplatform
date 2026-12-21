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
import { FlipReveal } from "@/components/fx/FlipReveal";
import { Sparkle } from "@/components/fx/Doodles";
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

  const wash = isCorrect
    ? "radial-gradient(115% 85% at 50% 0%, rgba(52,211,153,0.34) 0%, rgba(6,38,29,0.32) 44%, rgba(5,9,18,0.64) 100%)"
    : "radial-gradient(115% 85% at 50% 0%, rgba(251,113,133,0.34) 0%, rgba(46,10,27,0.32) 44%, rgba(9,5,16,0.64) 100%)";

  return (
    <motion.main
      key={effectKey}
      initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.992, y: 10 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={
        reduced
          ? { duration: 0.14, ease: "easeOut" }
          : { type: "spring", stiffness: 260, damping: 28 }
      }
      className="relative flex min-h-dvh flex-col items-center justify-between overflow-hidden px-5 py-6 text-center text-[#fff7e8]"
    >
      <motion.div
        aria-hidden="true"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: reduced ? 0.14 : 0.45, ease: "easeOut" }}
        className="pointer-events-none absolute inset-0 -z-10"
        style={{ background: wash }}
      />
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute -top-24 left-1/2 -z-10 h-72 w-[28rem] -translate-x-1/2 rounded-full blur-3xl",
          isCorrect ? "bg-emerald-400/25" : "bg-rose-500/25",
        )}
      />

      <p role="status" aria-live="polite" className="sr-only">
        {isCorrect
          ? `Correct! Plus ${points} points. Total score ${totalScore}.`
          : `Wrong answer. 0 points this round. Total score ${totalScore}.`}
      </p>

      <header className="flex w-full flex-wrap items-center justify-between gap-2">
        <Badge tone={isCorrect ? "correct" : "wrong"} tilt={-2}>
          Question {questionIndex + 1} of {totalQuestions}
        </Badge>
        {quizTitle ? (
          <span className="font-display text-sm font-bold text-[#fff4dc]/80">{quizTitle}</span>
        ) : null}
      </header>

      <section className="flex w-full max-w-md flex-1 flex-col items-center justify-center py-4">
        <FlipReveal className="flex flex-col items-center" delay={0.06}>
          <div className="-my-2">
            <LottieSlot
              name={isCorrect ? "check-correct" : "cross-wrong"}
              size={132}
              loop={false}
              label={isCorrect ? "Correct" : "Wrong"}
            />
          </div>

          <h1
            className={cn(
              "mt-3 font-display text-5xl leading-none font-extrabold tracking-tight sm:text-6xl",
              isCorrect ? "text-gradient" : "text-[#fff4dc]",
            )}
            style={
              isCorrect
                ? { filter: "drop-shadow(4px 5px 0 #24143f)" }
                : { textShadow: "4px 5px 0 rgba(10, 4, 22, 0.45)" }
            }
          >
            {isCorrect ? "Nailed it!" : "Ouch. Next one."}
          </h1>
          <p className="mt-3 max-w-xs font-sans text-base font-bold text-[#fff4dc]/90">
            {isCorrect
              ? "Lightning quick - points banked."
              : answered
                ? "Shake it off. The next one's yours."
                : "No lock-in this round - grab the next one."}
          </p>
        </FlipReveal>

        <div className="mt-4 flex flex-col items-center">
          {isCorrect || points > 0 ? (
            <>
              <div
                className="flex items-center gap-1 font-display text-6xl font-extrabold tracking-tight text-[#fde047] sm:text-7xl"
                style={{
                  textShadow: "4px 5px 0 #24143f",
                  filter: "drop-shadow(0 0 30px rgba(253, 224, 71, 0.4))",
                }}
              >
                +<NumberFlow value={displayPoints} />
              </div>
              <span className="mt-1 font-display text-base font-extrabold text-[#fff4dc]/85">
                points banked
              </span>
            </>
          ) : (
            <span className="paper-card rotate-1 px-4 py-1.5 font-display text-lg font-extrabold">
              0 pts this round
            </span>
          )}
        </div>

        {isCorrect && streak >= 2 ? (
          <motion.div
            initial={reduced ? { opacity: 0 } : { scale: 0.2, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={reduced ? { duration: 0.14 } : SPRING_BOUNCY}
            className="paper-card mt-4 inline-flex rotate-[-1.5deg] items-center gap-2 px-4 py-1.5"
            style={{ background: "linear-gradient(135deg, #fed7aa 0%, #fdba74 100%)" }}
          >
            <LottieSlot name="fire-streak" size={34} />
            <span className="font-display text-lg font-extrabold text-[#3d1a0d]">
              Streak ×{streak}
            </span>
          </motion.div>
        ) : isCorrect ? (
          <p className="mt-3 font-display text-sm font-bold text-[#fff4dc]/80">
            Streak started - keep the fire warm.
          </p>
        ) : null}

        {correctAnswerText ? (
          <FlipReveal className="mt-5 w-full" delay={0.18}>
            <div className="paper-card w-full rotate-[0.6deg] px-4 py-3 text-left">
              <p className="flex items-center gap-1.5 font-display text-sm font-extrabold text-[#24143f]/75">
                <Sparkle className="h-4 w-4" color="#db2777" />
                Correct answer
              </p>
              <p className="mt-1 flex items-center justify-center gap-2 text-center font-display text-2xl leading-tight font-extrabold text-[#24143f]">
                {isCorrect ? (
                  <Check className="h-5 w-5 text-[#047857]" strokeWidth={3.2} />
                ) : (
                  <X className="h-5 w-5 text-[#be123c]" strokeWidth={3.2} />
                )}
                {correctAnswerText}
              </p>
            </div>
          </FlipReveal>
        ) : null}

        <p className="mt-4 font-mono text-sm font-bold text-[#fff4dc]/90">
          Total score: <NumberFlow value={totalScore} />
        </p>
      </section>

      <footer className="flex w-full flex-col items-center gap-2">
        <div className="flex items-center gap-2 font-display text-sm font-bold text-[#fff4dc]/80">
          <LottieSlot name="loading-dots" size={30} />
          Waiting for the host to call the next move…
        </div>
      </footer>
    </motion.main>
  );
}
