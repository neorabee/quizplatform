"use client";

import { useState } from "react";
import { motion } from "motion/react";
import { Eye } from "lucide-react";
import { useCountdownRemaining } from "@/lib/clock";
import { resolveMediaUrl } from "@/lib/media";
import { SPRING_BOUNCY, useReducedMotionPreference } from "@/lib/motion";
import { useRoomStore } from "@/lib/store";
import { cn } from "@/lib/cn";
import { AnswerTile } from "@/components/game/AnswerTile";
import { TimerBar } from "@/components/game/TimerBar";
import { QuestionBubble, bubbleToneFor } from "@/components/game/QuestionBubble";
import { PausedOverlay } from "@/components/game/PausedOverlay";
import { AnswerShapeIcon } from "@/components/fx/FloatingShapes";
import { Badge } from "@/components/ui/Badge";

const OPTION_META = [
  {
    shape: "triangle" as const,
    bg: "bg-[#26102a]/90",
    bar: "bar-option-0",
    shapeFill: "text-[#ece4fb]",
    letter: "A",
  },
  {
    shape: "diamond" as const,
    bg: "bg-[#101a33]/90",
    bar: "bar-option-1",
    shapeFill: "text-[#ece4fb]",
    letter: "B",
  },
  {
    shape: "circle" as const,
    bg: "bg-[#2a0f1e]/90",
    bar: "bar-option-2",
    shapeFill: "text-[#ece4fb]",
    letter: "C",
  },
  {
    shape: "square" as const,
    bg: "bg-[#101a33]/90",
    bar: "bar-option-3",
    shapeFill: "text-[#ece4fb]",
    letter: "D",
  },
];

export function SpectatorQuestionScreen({ offsetMs }: { offsetMs: number }) {
  const reduced = useReducedMotionPreference();
  const question = useRoomStore((s) => s.currentQuestion);
  const liveDistribution = useRoomStore((s) => s.liveDistribution);
  const answeredCount = useRoomStore((s) => s.answeredCount);
  const totalPlayers = useRoomStore((s) => s.totalPlayers);
  const paused = useRoomStore((s) => s.paused);
  const remainingMsWhenPaused = useRoomStore((s) => s.remainingMsWhenPaused);

  const [imageFailed, setImageFailed] = useState(false);

  const remaining = useCountdownRemaining(question?.endsAt, offsetMs, paused);
  const effectiveRemaining =
    paused && typeof remainingMsWhenPaused === "number" ? remainingMsWhenPaused : remaining;
  const totalMs = (question?.timeLimitS ?? 20) * 1000;

  if (!question) {
    return null;
  }

  const imageSrc =
    question.type === "image" && question.imageUrl && !imageFailed
      ? resolveMediaUrl(question.imageUrl)
      : null;
  const options = question.options;
  const totalForBars = Math.max(1, totalPlayers);
  const distribution = options.map((_, idx) => liveDistribution[idx] ?? 0);
  const maxCount = Math.max(1, ...distribution);

  return (
    <main className="flex min-h-dvh flex-col px-4 pt-4 pb-20 text-[#ece4fb] sm:px-6 md:px-8 md:pt-6 md:pb-20 xl:px-12">
      <header className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="hot-pink" tilt={-2}>
            <Eye className="h-3.5 w-3.5" strokeWidth={2.75} />
            Spectating
          </Badge>
          <Badge tone="sun" tilt={1}>
            Question {question.index + 1} of {question.total}
          </Badge>
          {question.type === "multi" ? <Badge tone="sky">Select all that apply</Badge> : null}
          {question.type === "tf" ? <Badge tone="tangerine">True or False</Badge> : null}
          {question.type === "image" ? <Badge tone="lime">Picture Round</Badge> : null}
        </div>
        <span className="paper-card -rotate-1 px-3 py-0.5 font-mono text-sm font-bold">
          {answeredCount} / {totalPlayers} answered
        </span>
      </header>

      <div className="mt-3">
        <TimerBar remainingMs={effectiveRemaining} totalMs={totalMs} showClockSlot />
      </div>

      <section className="mt-4 grid flex-1 gap-5 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-start">
        <div>
          <QuestionBubble tone={bubbleToneFor(question.index)} compact>
            <motion.h1
              key={question.index}
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: 14, rotate: -1 }}
              animate={{ opacity: 1, y: 0, rotate: 0 }}
              transition={reduced ? { duration: 0.16 } : SPRING_BOUNCY}
              className="text-center font-display text-2xl leading-tight font-extrabold break-words text-[#ece4fb] sm:text-3xl md:text-4xl"
            >
              {question.text}
            </motion.h1>

            {imageSrc ? (
              <div className="mt-3 flex justify-center" style={{ perspective: 900 }}>
                <motion.img
                  src={imageSrc}
                  alt="Question visual"
                  initial={reduced ? { opacity: 0 } : { opacity: 0, rotateY: -80 }}
                  animate={{ opacity: 1, rotateY: 0 }}
                  transition={SPRING_BOUNCY}
                  onError={() => setImageFailed(true)}
                  className="max-h-44 -rotate-1 rounded-[0.9rem_1.2rem_0.85rem_1.25rem/1.15rem_0.85rem_1.25rem_0.95rem] border-[2.5px] border-[#b9a3f0] bg-[#1a1238] object-contain shadow-[0_2px_0_rgba(3,2,8,0.5)]"
                />
              </div>
            ) : null}
          </QuestionBubble>

          <div className="mt-2 grid gap-4 md:grid-cols-2">
            {options.map((option, idx) => (
              <AnswerTile key={idx} index={idx} label={option} compact />
            ))}
          </div>
        </div>

        <section className="paper-card p-4 md:p-5" aria-label="Live answer distribution">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 -rotate-3 items-center justify-center rounded-[0.65rem_0.85rem_0.6rem_0.9rem/0.8rem_0.6rem_0.9rem_0.7rem] border-2 border-[#8b5cf6]/60 bg-[#101a33]/90 text-[#dbeafe] shadow-[0_2px_0_rgba(3,2,8,0.5)]">
                <Eye className="h-4 w-4" strokeWidth={3} />
              </span>
              <h2 className="font-display text-xl font-extrabold text-[#e6dcfb]">Live answers</h2>
            </div>
            <span className="rotate-1 rounded-[0.9rem_1.2rem_0.85rem_1.25rem/1.15rem_0.85rem_1.25rem_0.95rem] border-2 border-[#8b5cf6]/60 bg-[#1b1238]/90 px-2.5 py-1 font-mono text-sm font-bold text-[#e6dcfb] shadow-[0_2px_0_rgba(3,2,8,0.5)]">
              {answeredCount} / {totalPlayers} in
            </span>
          </div>

          <div className="mt-4 space-y-3.5">
            {options.map((option, idx) => {
              const meta = OPTION_META[idx % 4] ?? OPTION_META[0]!;
              const count = distribution[idx] ?? 0;
              const share = Math.min(1, count / totalForBars);
              const isLeading = count > 0 && count === maxCount;
              return (
                <div key={idx} aria-label={`${option}: ${count} answers`}>
                  <div className="flex items-center gap-2">
                    <span
                      className={cn(
                        "flex h-8 w-8 shrink-0 -rotate-3 items-center justify-center rounded-[0.6rem_0.8rem_0.55rem_0.85rem/0.75rem_0.55rem_0.85rem_0.65rem] border-2 border-[#8b5cf6]/60",
                        meta.bg,
                        meta.shapeFill,
                      )}
                    >
                      <AnswerShapeIcon shape={meta.shape} className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1 truncate font-display text-base font-bold text-[#e6dcfb] md:text-lg">
                      {option}
                    </span>
                    <span className="font-mono text-sm font-bold text-[#e6dcfb]">
                      {count}
                      {isLeading ? " · top" : ""}
                    </span>
                  </div>
                  <div className="relative mt-1.5 h-5 overflow-hidden rounded-full border-2 border-[#8b5cf6]/60/25 bg-[#24143f]/10">
                    <motion.div
                      animate={{ scaleX: share }}
                      transition={
                        reduced
                          ? { duration: 0.15 }
                          : { type: "spring", stiffness: 240, damping: 24 }
                      }
                      style={{ transformOrigin: "left center" }}
                      className={cn("h-full w-full rounded-full", meta.bar)}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <p className="mt-4 border-t-2 border-solid border-[#8b5cf6]/60/25 pt-3 font-sans text-sm font-bold text-[#e6dcfb]/75">
            Bars fill as players lock in. You&apos;re in spectator mode - no tapping required.
          </p>
        </section>
      </section>

      <footer className="mt-5 flex flex-wrap items-center justify-between gap-2 font-display text-sm font-bold text-[#ece4fb]/85 md:text-base">
        <span className="inline-flex items-center gap-2">
          <Eye className="h-4 w-4" strokeWidth={2.9} />
          Spectator mode - answers are read-only, but your commentary is free.
        </span>
        <span className="font-mono text-[11px] font-bold opacity-80">
          Fastest fingers are still scrambling…
        </span>
      </footer>

      {paused ? <PausedOverlay remainingMs={effectiveRemaining} /> : null}
    </main>
  );
}
