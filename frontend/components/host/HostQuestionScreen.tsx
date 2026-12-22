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
import { QuestionBubble, bubbleToneFor } from "@/components/game/QuestionBubble";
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
const MAX_STATUS_AVATARS = 60;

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
  const displayTotal = totalPlayers || players.length;
  const shownPlayers = players.slice(0, MAX_STATUS_AVATARS);

  return (
    <main className="flex min-h-dvh flex-col px-4 pt-4 pb-24 text-[#fff7e8] sm:px-6 md:px-8 md:pt-6 md:pb-24 xl:px-12">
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
              className="inline-flex -rotate-2 items-center gap-1.5 rounded-[0.9rem_1.15rem_0.85rem_1.2rem/1.1rem_0.85rem_1.2rem_0.95rem] border-2 border-[#2b1947] bg-[#ff4d6d] px-3 py-1 font-display text-sm font-extrabold text-white shadow-[3px_3px_0_rgba(10,4,22,0.38)]"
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
        <QuestionBubble
          tone={bubbleToneFor(question.index)}
          className="relative mx-auto w-full max-w-5xl"
        >
          {reduced ? (
            <motion.h1
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.18 }}
              className="text-center font-display text-3xl leading-tight font-extrabold break-words text-[#fff7e8] drop-shadow-[0_3px_0_rgba(40,10,70,0.35)] sm:text-4xl md:text-5xl xl:text-6xl"
            >
              {question.text}
            </motion.h1>
          ) : (
            <motion.h1
              variants={WORD_PARENT}
              initial="hidden"
              animate="show"
              aria-label={question.text}
              className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-center font-display text-3xl leading-tight font-extrabold break-words text-[#fff7e8] drop-shadow-[0_3px_0_rgba(40,10,70,0.35)] sm:text-4xl md:text-5xl xl:text-6xl"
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
                className="max-h-48 rotate-1 rounded-[1rem_1.3rem_0.95rem_1.35rem/1.25rem_0.95rem_1.35rem_1.05rem] border-[2.5px] border-[#fff4dc] bg-[#1a1238] object-contain shadow-[4px_5px_0_rgba(10,4,22,0.42)] md:max-h-56"
                style={{ boxShadow: "var(--shadow-card)" }}
              />
            </div>
          ) : null}
        </QuestionBubble>

        <div
          className={
            question.type === "tf"
              ? "mx-auto grid w-full max-w-5xl gap-4 md:grid-cols-2"
              : "mx-auto grid w-full max-w-5xl gap-4 md:grid-cols-2 md:gap-5"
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

      <section className="relative shrink-0 rounded-[1.8rem_2.3rem_2rem_2.5rem/2.2rem_1.8rem_2.5rem_2rem] border-[2.5px] border-[#fff4dc]/60 bg-[radial-gradient(80%_90%_at_8%_0%,rgba(125,211,252,0.24)_0%,transparent_58%),linear-gradient(110deg,rgba(14,60,96,0.72)_0%,rgba(26,18,56,0.82)_100%)] p-3.5 text-[#fff7e8] shadow-[0_5px_0_rgba(10,4,22,0.34)] backdrop-blur-md md:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 -rotate-3 items-center justify-center rounded-[0.65rem_0.85rem_0.6rem_0.9rem/0.8rem_0.6rem_0.9rem_0.7rem] border-2 border-[#2b1947] bg-[#7dd3fc] text-[#0c2a44] shadow-[2px_2px_0_rgba(10,4,22,0.35)]">
              <Users className="h-4 w-4" strokeWidth={3} />
            </span>
            <h2 className="font-display text-lg font-extrabold md:text-xl">Who&apos;s locked in</h2>
          </div>
          <span
            aria-hidden="true"
            data-testid="answered-count"
            className="paper-card rotate-[0.8deg] px-3 py-0.5 font-mono text-sm font-bold"
          >
            <Typewriter
              text={`${answeredCount} / ${displayTotal} answered`}
              enabled={!reduced}
            />
          </span>
          <span role="status" aria-live="polite" className="sr-only">
            {answeredCount} of {displayTotal} players locked in
          </span>
        </div>

        {displayTotal === 0 ? (
          <p className="mt-2 font-sans text-sm font-bold text-[#fff4dc]/70">
            No players in the room yet.
          </p>
        ) : (
          <>
            <ul className="mt-3 flex flex-wrap items-start gap-3" aria-label="Player answer status">
              {shownPlayers.map((player) => {
              const answered = answeredIds.includes(player.id);
              return (
                <li
                  key={player.id}
                  title={`${player.name} - ${answered ? "locked in" : "still thinking"}`}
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
                            className="relative drop-shadow-[0_0_18px_rgba(139,92,246,0.25)]"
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
                              className="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-[#2b1947] bg-[#6ee7b7] text-[#052e22]"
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
                            className="paper-card flex h-[52px] w-[52px] -rotate-2 items-center justify-center font-display text-xl font-extrabold opacity-80"
                          >
                            {player.name.trim().charAt(0) || "?"}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                    <span className="max-w-16 truncate text-center font-display text-xs font-bold text-[#fff4dc]/85">
                      {player.name}
                    </span>
                  </div>
                </li>
              );
            })}
            </ul>
            {displayTotal > shownPlayers.length ? (
              <p className="mt-2 font-sans text-xs font-bold text-[#fff4dc]/75">
                Showing {shownPlayers.length} of {displayTotal} players - the counter includes
                everyone.
              </p>
            ) : null}
          </>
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
