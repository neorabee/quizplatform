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
import { PausedOverlay } from "@/components/game/PausedOverlay";
import { AnswerShapeIcon } from "@/components/fx/FloatingShapes";
import { Badge } from "@/components/ui/Badge";

const OPTION_META = [
  {
    shape: "triangle" as const,
    bg: "bg-hot-pink",
    text: "text-paper",
    shapeFill: "text-paper",
    letter: "A",
  },
  {
    shape: "diamond" as const,
    bg: "bg-sky",
    text: "text-ink",
    shapeFill: "text-paper",
    letter: "B",
  },
  {
    shape: "circle" as const,
    bg: "bg-sun",
    text: "text-ink",
    shapeFill: "text-paper",
    letter: "C",
  },
  {
    shape: "square" as const,
    bg: "bg-lime",
    text: "text-ink",
    shapeFill: "text-paper",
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
    <main className="flex min-h-dvh flex-col bg-paper px-4 py-4 text-ink sm:px-6 md:px-8 md:py-6 xl:px-12">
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
        <span className="rounded-full border-[3px] border-ink bg-paper px-3 py-1 font-mono text-xs font-bold">
          {answeredCount} / {totalPlayers} answered
        </span>
      </header>

      <div className="mt-3">
        <TimerBar remainingMs={effectiveRemaining} totalMs={totalMs} showClockSlot />
      </div>

      <section className="mt-4 grid flex-1 gap-5 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-start">
        <div>
          <motion.h1
            key={question.index}
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 14, rotate: -1 }}
            animate={{ opacity: 1, y: 0, rotate: 0 }}
            transition={reduced ? { duration: 0.16 } : SPRING_BOUNCY}
            className="font-display text-2xl leading-tight break-words sm:text-3xl md:text-4xl"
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
                className="max-h-44 rounded-2xl border-4 border-ink bg-white object-contain"
                style={{ boxShadow: "5px 5px 0px var(--ink)" }}
              />
            </div>
          ) : null}

          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {options.map((option, idx) => (
              <AnswerTile key={idx} index={idx} label={option} compact />
            ))}
          </div>
        </div>

        <section
          className="rounded-2xl border-4 border-ink bg-white p-4 md:p-5"
          style={{ boxShadow: "6px 6px 0px var(--ink)" }}
          aria-label="Live answer distribution"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Eye className="h-5 w-5" strokeWidth={2.75} />
              <h2 className="font-display text-lg tracking-wide uppercase">Live answers</h2>
            </div>
            <span className="rounded-full border-[3px] border-ink bg-sun px-2.5 py-1 font-mono text-xs font-bold">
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
                        "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-[3px] border-ink",
                        meta.bg,
                        meta.shapeFill,
                      )}
                    >
                      <AnswerShapeIcon shape={meta.shape} className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1 truncate font-display text-sm md:text-base">
                      {option}
                    </span>
                    <span className="font-mono text-sm font-bold">
                      {count}
                      {isLeading ? " · top" : ""}
                    </span>
                  </div>
                  <div className="relative mt-1.5 h-5 overflow-hidden rounded-full border-[3px] border-ink bg-paper">
                    <motion.div
                      animate={{ scaleX: share }}
                      transition={
                        reduced
                          ? { duration: 0.15 }
                          : { type: "spring", stiffness: 240, damping: 24 }
                      }
                      style={{ transformOrigin: "left center" }}
                      className={cn("h-full w-full", meta.bg)}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <p className="mt-4 border-t-[3px] border-dashed border-ink/25 pt-3 text-xs font-bold text-ink/65">
            Bars fill as players lock in. You&apos;re in spectator mode — no tapping required.
          </p>
        </section>
      </section>

      <footer className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm font-extrabold text-ink/65">
        <span className="inline-flex items-center gap-2">
          <Eye className="h-4 w-4" strokeWidth={2.75} />
          Spectator mode — answers are read-only, but your commentary is free.
        </span>
        <span className="font-mono text-[11px] uppercase">
          Fastest fingers are still scrambling…
        </span>
      </footer>

      {paused ? <PausedOverlay remainingMs={effectiveRemaining} /> : null}
    </main>
  );
}
