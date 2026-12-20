"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { SOCKET_EVENTS, type AnswerAckPayload, type QuestionShowPayload } from "@quizblast/shared";
import { useCountdownRemaining } from "@/lib/clock";
import { SPRING_BOUNCY, useReducedMotionPreference } from "@/lib/motion";
import { getSocketClient } from "@/lib/socket";
import { sound } from "@/lib/sound";
import { useRoomStore } from "@/lib/store";
import { cn } from "@/lib/cn";
import { AnswerTile } from "@/components/game/AnswerTile";
import { LottieSlot } from "@/components/fx/LottieSlot";
import { TimerBar } from "@/components/game/TimerBar";
import { PausedOverlay } from "@/components/game/PausedOverlay";
import { Badge } from "@/components/ui/Badge";

export function PlayerQuestionScreen({ offsetMs }: { offsetMs: number }) {
  const reduced = useReducedMotionPreference();
  const question = useRoomStore((s) => s.currentQuestion);
  const hasAnswered = useRoomStore((s) => s.hasAnswered);
  const submittedChoice = useRoomStore((s) => s.submittedChoice);
  const paused = useRoomStore((s) => s.paused);
  const remainingMsWhenPaused = useRoomStore((s) => s.remainingMsWhenPaused);
  const connected = useRoomStore((s) => s.connected);

  const [ackMessage, setAckMessage] = useState<string | null>(null);
  const [imageFailed, setImageFailed] = useState(false);

  const remaining = useCountdownRemaining(question?.endsAt, offsetMs, paused);
  const effectiveRemaining =
    paused && typeof remainingMsWhenPaused === "number" ? remainingMsWhenPaused : remaining;
  const totalMs = (question?.timeLimitS ?? 20) * 1000;

  useEffect(() => {
    setAckMessage(null);
    setImageFailed(false);
  }, [question?.index]);

  useEffect(() => {
    const socket = getSocketClient();
    const onAck = (raw: unknown) => {
      const ack = raw as Partial<AnswerAckPayload> | null;
      if (!ack || typeof ack.accepted !== "boolean") return;
      if (ack.accepted) {
        setAckMessage(null);
        return;
      }
      if (ack.reason === "duplicate") return;
      if (ack.reason === "late" || ack.reason === "invalid_phase") {
        setAckMessage("Too slow — this one just closed!");
      } else if (ack.reason === "spectator") {
        setAckMessage("Spectators can't answer this one.");
      } else if (ack.reason === "not_in_room") {
        setAckMessage("Your seat slipped — hold tight while we reconnect.");
      } else {
        setAckMessage("That tap didn't lock in. Hang tight!");
      }
    };
    socket.on(SOCKET_EVENTS.ANSWER_ACK, onAck);
    return () => {
      socket.off(SOCKET_EVENTS.ANSWER_ACK, onAck);
    };
  }, []);

  if (!question) {
    return null;
  }

  return (
    <PlayerQuestionBody
      key={question.index}
      question={question}
      hasAnswered={hasAnswered}
      submittedChoice={submittedChoice}
      paused={paused}
      connected={connected}
      effectiveRemaining={effectiveRemaining}
      totalMs={totalMs}
      reduced={reduced}
      ackMessage={ackMessage}
      imageFailed={imageFailed}
      onImageError={() => setImageFailed(true)}
    />
  );
}

function PlayerQuestionBody({
  question,
  hasAnswered,
  submittedChoice,
  paused,
  connected,
  effectiveRemaining,
  totalMs,
  reduced,
  ackMessage,
  imageFailed,
  onImageError,
}: {
  question: QuestionShowPayload;
  hasAnswered: boolean;
  submittedChoice?: number[];
  paused: boolean;
  connected: boolean;
  effectiveRemaining: number;
  totalMs: number;
  reduced: boolean;
  ackMessage: string | null;
  imageFailed: boolean;
  onImageError: () => void;
}) {
  const pickedIndex =
    hasAnswered && submittedChoice && submittedChoice.length > 0 ? submittedChoice[0]! : null;

  const handleSelect = (idx: number) => {
    if (hasAnswered || paused || !connected) return;
    const choice = [idx];
    useRoomStore.getState().markAnsweredLocally(choice);
    sound.play("answer-lock", 0.75);
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      try {
        navigator.vibrate(30);
      } catch {
        // Haptics can be blocked by browser policies — ignore
      }
    }
    getSocketClient().emit(SOCKET_EVENTS.ANSWER_SUBMIT, {
      questionIndex: question.index,
      choice,
    });
  };

  return (
    <main className="flex min-h-dvh flex-col bg-paper px-4 py-4 pb-6 text-ink">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <Badge tone="sun" tilt={-2}>
          Question {question.index + 1} of {question.total}
        </Badge>
        {paused ? <Badge tone="wrong">Paused</Badge> : null}
      </header>

      <div className="mt-3">
        <TimerBar remainingMs={effectiveRemaining} totalMs={totalMs} />
      </div>

      <section className="mt-4">
        <motion.h1
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={reduced ? { duration: 0.16 } : SPRING_BOUNCY}
          className="font-display text-2xl leading-snug break-words sm:text-3xl"
        >
          {question.text}
        </motion.h1>

        {question.imageUrl && !imageFailed ? (
          <div className="mt-3 flex justify-center" style={{ perspective: 900 }}>
            <motion.img
              src={question.imageUrl}
              alt="Question visual"
              initial={reduced ? { opacity: 0 } : { opacity: 0, rotateY: -80 }}
              animate={{ opacity: 1, rotateY: 0 }}
              transition={SPRING_BOUNCY}
              onError={onImageError}
              className="max-h-40 rounded-2xl border-4 border-ink bg-white object-contain"
              style={{ boxShadow: "5px 5px 0px var(--ink)" }}
            />
          </div>
        ) : null}
      </section>

      <section className="mt-4 flex flex-1 flex-col justify-center gap-3">
        {question.options.map((option, idx) => {
          const isPicked = pickedIndex === idx;
          const lockedOther = pickedIndex !== null && pickedIndex !== idx;
          const interactive = pickedIndex === null && connected && !paused;
          return (
            <motion.div
              key={`${question.index}-${idx}`}
              initial={reduced ? { opacity: 0 } : { opacity: 0, x: idx % 2 === 0 ? -36 : 36 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{
                type: "spring",
                stiffness: 400,
                damping: 24,
                delay: reduced ? 0 : idx * 0.05,
              }}
            >
              <AnswerTile
                index={idx}
                label={option}
                compact
                selected={isPicked}
                lockedOther={lockedOther}
                disabled={!interactive}
                onSelect={interactive ? () => handleSelect(idx) : undefined}
                className="min-h-[4.6rem]"
              />
            </motion.div>
          );
        })}
      </section>

      <footer className="mt-4 min-h-24" aria-live="polite">
        <AnimatePresence mode="wait">
          {pickedIndex !== null ? (
            <motion.div
              key="locked-in"
              initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.9, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={reduced ? { duration: 0.14 } : SPRING_BOUNCY}
              className="flex items-center justify-center gap-3 rounded-2xl border-4 border-ink bg-lime px-4 py-3 text-ink"
              style={{ boxShadow: "5px 5px 0px var(--ink)" }}
            >
              <LottieSlot name="loading-dots" size={40} />
              <div className="text-left">
                <p className="font-display text-xl leading-none">Locked in! Waiting…</p>
                <p className="mt-0.5 text-xs font-bold text-ink/70">
                  Fingers crossed — the reveal is coming.
                </p>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="prompt"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="space-y-2"
            >
              <p
                className={cn(
                  "rounded-2xl border-[3px] border-dashed border-ink/35 px-4 py-3 text-center text-sm font-extrabold",
                  !connected ? "bg-sun/70 text-ink" : "text-ink/65",
                )}
              >
                {connected
                  ? "Tap an answer — it locks the second you do."
                  : "Reconnecting — hang tight before you tap!"}
              </p>
              {ackMessage ? (
                <p
                  role="alert"
                  className="rounded-2xl border-4 border-ink bg-wrong px-4 py-2.5 text-center text-sm font-extrabold text-paper"
                  style={{ boxShadow: "4px 4px 0px var(--ink)" }}
                >
                  {ackMessage}
                </p>
              ) : null}
            </motion.div>
          )}
        </AnimatePresence>
      </footer>

      {paused ? <PausedOverlay remainingMs={effectiveRemaining} /> : null}
    </main>
  );
}
