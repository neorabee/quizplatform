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
import { LottieSlot } from "@/components/fx/LottieSlot";
import { Badge } from "@/components/ui/Badge";

const BAR_COLORS = [
  "bg-hot-pink text-paper",
  "bg-sky text-ink",
  "bg-sun text-ink",
  "bg-lime text-ink",
];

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
    <main className="flex min-h-dvh flex-col bg-paper px-4 py-4 text-ink sm:px-6 md:px-8 md:py-6 xl:px-12">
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
        <p className="font-mono text-xs font-bold tracking-[0.2em] text-ink/60 uppercase">
          {totalAnswers} {totalAnswers === 1 ? "answer" : "answers"} locked in
        </p>
      </header>

      <section className="mt-4 flex flex-1 flex-col gap-5">
        <div className="text-center">
          <h1 className="font-display text-2xl leading-tight break-words sm:text-3xl md:text-4xl">
            {question.text}
          </h1>
          <AnimatePresence>
            {revealed ? (
              <motion.p
                initial={reduced ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={SPRING_BOUNCY}
                className="mt-3 inline-block rounded-full border-[3px] border-ink bg-correct px-4 py-1.5 font-display text-base text-ink md:text-lg"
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
                className="mt-3 font-display text-base tracking-wider text-ink/60 uppercase"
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
              <div
                className="rounded-2xl border-4 border-ink bg-white p-3 md:col-span-2"
                style={{ boxShadow: "5px 5px 0px var(--ink)" }}
              >
                <h3 className="font-display text-sm tracking-wide uppercase">Quickest thinkers</h3>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {topScorers.map((row) => {
                    const summary = playerMap.get(row.playerId);
                    return (
                      <motion.li
                        key={row.playerId}
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={SPRING_BOUNCY}
                        className="flex items-center gap-2 rounded-xl border-[3px] border-ink bg-lime/40 px-2 py-1.5"
                      >
                        <Avatar
                          seed={summary?.avatarSeed ?? `fun-emoji:${row.playerId}`}
                          name={summary?.name ?? "Player"}
                          size={30}
                        />
                        <span className="font-display text-sm">{summary?.name ?? "Player"}</span>
                        <span className="font-mono text-xs font-bold">+{row.pointsGained}</span>
                      </motion.li>
                    );
                  })}
                </ul>
              </div>
            ) : null}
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

      <footer className="mt-4 flex items-center justify-center gap-2 text-sm font-extrabold text-ink/65">
        <LottieSlot name="loading-dots" size={30} />
        Waiting for the host to keep the chaos rolling…
      </footer>
    </main>
  );
}
