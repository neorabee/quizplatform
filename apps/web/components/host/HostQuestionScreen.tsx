"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, Eye, Users } from "lucide-react";
import { SOCKET_EVENTS } from "@quizblast/shared";
import type { QuestionShowPayload } from "@quizblast/shared";
import { useCountdownRemaining } from "@/lib/clock";
import { resolveMediaUrl } from "@/lib/media";
import { SPRING_BOUNCY, useReducedMotionPreference } from "@/lib/motion";
import { getSocketClient } from "@/lib/socket";
import { sound } from "@/lib/sound";
import { useRoomStore } from "@/lib/store";
import { Avatar } from "@/components/game/Avatar";
import { AnswerTile } from "@/components/game/AnswerTile";
import { TimerBar } from "@/components/game/TimerBar";
import { Typewriter } from "@/components/game/TypewriterText";
import { PausedOverlay } from "@/components/game/PausedOverlay";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

const WORD_PARENT = {
  hidden: {},
  show: {
    transition: {
      staggerChildren: 0.055,
    },
  },
};

export function HostQuestionScreen({ offsetMs }: { offsetMs: number }) {
  const reduced = useReducedMotionPreference();
  const question = useRoomStore((s) => s.currentQuestion);
  const players = useRoomStore((s) => s.players);
  const answeredIds = useRoomStore((s) => s.answeredIds);
  const answeredCount = useRoomStore((s) => s.answeredCount);
  const totalPlayers = useRoomStore((s) => s.totalPlayers);
  const paused = useRoomStore((s) => s.paused);
  const remainingMsWhenPaused = useRoomStore((s) => s.remainingMsWhenPaused);

  const [imageFailed, setImageFailed] = useState(false);
  const whooshPlayedRef = useRef(false);

  const remaining = useCountdownRemaining(question?.endsAt, offsetMs, paused);
  const effectiveRemaining =
    paused && typeof remainingMsWhenPaused === "number" ? remainingMsWhenPaused : remaining;
  const totalMs = (question?.timeLimitS ?? 20) * 1000;
  const isUrgent = !paused && remaining > 0 && remaining <= 5000;

  useEffect(() => {
    if (!whooshPlayedRef.current) {
      whooshPlayedRef.current = true;
      sound.play("whoosh", 0.65);
    }
  }, []);

  useEffect(() => {
    if (isUrgent) {
      sound.loop("timer-loop", 0.45);
    } else {
      sound.stopLoop("timer-loop");
    }
    return () => {
      sound.stopLoop("timer-loop");
    };
  }, [isUrgent]);

  useEffect(() => {
    setImageFailed(false);
  }, [question?.index]);

  if (!question) {
    return null;
  }
  return (
    <HostQuestionBody
      key={question.index}
      question={question}
      players={players}
      answeredIds={answeredIds}
      answeredCount={answeredCount}
      totalPlayers={totalPlayers}
      paused={paused}
      effectiveRemaining={effectiveRemaining}
      totalMs={totalMs}
      isUrgent={isUrgent}
      reduced={reduced}
      imageFailed={imageFailed}
      onImageError={() => setImageFailed(true)}
    />
  );
}

function HostQuestionBody({
  question,
  players,
  answeredIds,
  answeredCount,
  totalPlayers,
  paused,
  effectiveRemaining,
  totalMs,
  isUrgent,
  reduced,
  imageFailed,
  onImageError,
}: {
  question: QuestionShowPayload;
  players: ReturnType<typeof useRoomStore.getState>["players"];
  answeredIds: string[];
  answeredCount: number;
  totalPlayers: number;
  paused: boolean;
  effectiveRemaining: number;
  totalMs: number;
  isUrgent: boolean;
  reduced: boolean;
  imageFailed: boolean;
  onImageError: () => void;
}) {
  const words = question.text.trim().split(/\s+/).filter(Boolean);

  return (
    <main className="flex min-h-dvh flex-col bg-paper px-4 py-4 text-ink sm:px-6 md:px-8 md:py-6 xl:px-12">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <Badge tone="sun" tilt={-2}>
            Question {question.index + 1} of {question.total}
          </Badge>
          {question.type === "multi" ? (
            <Badge tone="sky" tilt={1}>
              Select all that apply
            </Badge>
          ) : null}
          {question.type === "tf" ? (
            <Badge tone="hot-pink" tilt={1}>
              True or False
            </Badge>
          ) : null}
          {question.type === "image" ? (
            <Badge tone="lime" tilt={1}>
              Picture Round
            </Badge>
          ) : null}
          {isUrgent ? (
            <motion.span
              animate={reduced ? undefined : { scale: [1, 1.08, 1] }}
              transition={{ duration: 0.5, repeat: Infinity }}
              className="inline-flex items-center gap-1.5 rounded-full border-[3px] border-ink bg-wrong px-3 py-1 font-display text-xs tracking-wider text-paper uppercase"
            >
              Final 5 seconds!
            </motion.span>
          ) : null}
        </div>

        <Button
          variant="paper"
          size="sm"
          onClick={() => getSocketClient().emit(SOCKET_EVENTS.HOST_NEXT)}
          disabled={paused}
        >
          <Eye className="h-4 w-4" strokeWidth={2.75} />
          Reveal Answer
        </Button>
      </header>

      <div className="mt-3">
        <TimerBar
          remainingMs={effectiveRemaining}
          totalMs={totalMs}
          showClockSlot
          className="max-w-5xl"
        />
      </div>

      <section className="flex flex-1 flex-col justify-center gap-5 py-4 md:gap-6 md:py-6">
        <div className="mx-auto w-full max-w-6xl">
          {reduced ? (
            <motion.h1
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.18 }}
              className="text-center font-display text-3xl leading-tight break-words sm:text-4xl md:text-5xl xl:text-6xl"
            >
              {question.text}
            </motion.h1>
          ) : (
            <motion.h1
              variants={WORD_PARENT}
              initial="hidden"
              animate="show"
              aria-label={question.text}
              className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-center font-display text-3xl leading-tight break-words sm:text-4xl md:text-5xl xl:text-6xl"
            >
              {words.map((word, idx) => (
                <motion.span
                  key={`${word}-${idx}`}
                  variants={{
                    hidden: {
                      opacity: 0,
                      y: 38,
                      rotate: idx % 2 === 0 ? -4 : 4,
                    },
                    show: { opacity: 1, y: 0, rotate: 0 },
                  }}
                  transition={SPRING_BOUNCY}
                  className="inline-block"
                >
                  {word}
                </motion.span>
              ))}
            </motion.h1>
          )}

          {question.imageUrl && !imageFailed ? (
            <div className="mt-4 flex justify-center" style={{ perspective: 1000 }}>
              <motion.img
                src={resolveMediaUrl(question.imageUrl) ?? undefined}
                alt="Question visual"
                initial={reduced ? { opacity: 0 } : { opacity: 0, rotateY: -85 }}
                animate={{ opacity: 1, rotateY: 0 }}
                transition={SPRING_BOUNCY}
                onError={onImageError}
                className="max-h-48 rounded-2xl border-4 border-ink bg-white object-contain md:max-h-56"
                style={{ boxShadow: "6px 6px 0px var(--ink)" }}
              />
            </div>
          ) : null}
        </div>

        <div
          className={
            question.type === "tf"
              ? "mx-auto grid w-full max-w-5xl gap-4 md:grid-cols-2"
              : "mx-auto grid w-full max-w-5xl gap-3 md:grid-cols-2 md:gap-4"
          }
        >
          {question.options.map((option, idx) => (
            <motion.div
              key={`${question.index}-${idx}`}
              initial={
                reduced
                  ? { opacity: 0 }
                  : { opacity: 0, x: idx % 2 === 0 ? -78 : 78, rotate: idx % 2 === 0 ? -2 : 2 }
              }
              animate={{ opacity: 1, x: 0, rotate: 0 }}
              transition={{
                type: "spring",
                stiffness: 380,
                damping: 24,
                delay: reduced ? 0 : 0.07 * idx,
              }}
            >
              <AnswerTile
                index={idx}
                label={option}
                className={question.type === "tf" ? "min-h-32 md:min-h-40" : undefined}
              />
            </motion.div>
          ))}
        </div>
      </section>

      <section
        className="shrink-0 rounded-2xl border-4 border-ink bg-sky/40 p-3 md:p-4"
        style={{ boxShadow: "5px 5px 0px var(--ink)" }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5" strokeWidth={2.75} />
            <h2 className="font-display text-base tracking-wide uppercase md:text-lg">
              Who&apos;s locked in
            </h2>
          </div>
          <span
            aria-hidden="true"
            className="rounded-full border-[3px] border-ink bg-paper px-3 py-1 font-mono text-sm font-bold"
            data-testid="answered-count"
          >
            <Typewriter
              text={`${answeredCount} / ${totalPlayers || players.length} answered`}
              enabled={!reduced}
            />
          </span>
          <span role="status" aria-live="polite" className="sr-only">
            {answeredCount} of {totalPlayers || players.length} players locked in
          </span>
        </div>

        {players.length === 0 ? (
          <p className="mt-2 text-sm font-bold text-ink/65">No players in the room yet.</p>
        ) : (
          <ul className="mt-3 flex flex-wrap items-start gap-2.5" aria-label="Player answer status">
            {players.map((player) => {
              const answered = answeredIds.includes(player.id);
              return (
                <li
                  key={player.id}
                  title={`${player.name} — ${answered ? "locked in" : "still thinking"}`}
                >
                  <div className="flex flex-col items-center gap-1">
                    <div className="relative flex h-[52px] w-[52px] items-center justify-center">
                      <AnimatePresence mode="wait" initial={false}>
                        {answered ? (
                          <motion.div
                            key="locked"
                            initial={
                              reduced
                                ? { opacity: 0 }
                                : { scale: 0.2, rotate: -14, opacity: 0, y: 10 }
                            }
                            animate={{ scale: 1, rotate: 0, opacity: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.6 }}
                            transition={reduced ? { duration: 0.14 } : SPRING_BOUNCY}
                            className="relative drop-shadow-[3px_3px_0_var(--ink)]"
                          >
                            <Avatar
                              seed={player.avatarSeed}
                              name={player.name}
                              size={52}
                              connected={player.connected}
                              selected
                            />
                            <motion.span
                              initial={reduced ? undefined : { scale: 0 }}
                              animate={{ scale: 1 }}
                              transition={SPRING_BOUNCY}
                              className="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-ink bg-correct text-ink"
                            >
                              <Check className="h-3 w-3" strokeWidth={3.5} />
                            </motion.span>
                          </motion.div>
                        ) : (
                          <motion.div
                            key="waiting"
                            initial={reduced ? { opacity: 0 } : { scale: 0.85, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ opacity: 0, scale: 0.85 }}
                            transition={{ duration: 0.16 }}
                            className="flex h-[52px] w-[52px] items-center justify-center rounded-2xl border-[3px] border-dashed border-ink/45 bg-paper/70 font-display text-lg text-ink/35 uppercase"
                          >
                            {player.name.trim().charAt(0) || "?"}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                    <span className="max-w-14 truncate text-center font-mono text-[10px] font-bold text-ink/65">
                      {player.name}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {paused ? (
        <PausedOverlay
          remainingMs={effectiveRemaining}
          onResume={() => getSocketClient().emit(SOCKET_EVENTS.HOST_RESUME)}
        />
      ) : null}
    </main>
  );
}
