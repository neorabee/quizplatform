"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check } from "lucide-react";
import { SOCKET_EVENTS, type AnswerAckPayload, type QuestionShowPayload } from "@quizblast/shared";
import { useCountdownRemaining } from "@/lib/clock";
import { resolveMediaUrl } from "@/lib/media";
import { SPRING_BOUNCY, useReducedMotionPreference } from "@/lib/motion";
import { getSocketClient } from "@/lib/socket";
import { sound } from "@/lib/sound";
import { useRoomStore } from "@/lib/store";
import { cn } from "@/lib/cn";
import { AnswerTile } from "@/components/game/AnswerTile";
import { LottieSlot } from "@/components/fx/LottieSlot";
import { TimerBar } from "@/components/game/TimerBar";
import { QuestionBubble, bubbleToneFor } from "@/components/game/QuestionBubble";
import { PausedOverlay } from "@/components/game/PausedOverlay";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

export function PlayerQuestionScreen({ offsetMs }: { offsetMs: number }) {
  const question = useRoomStore((s) => s.currentQuestion);
  if (!question) {
    return null;
  }
  return <PlayerQuestionBody key={question.index} question={question} offsetMs={offsetMs} />;
}

function PlayerQuestionBody({
  question,
  offsetMs,
}: {
  question: QuestionShowPayload;
  offsetMs: number;
}) {
  const reduced = useReducedMotionPreference();
  const hasAnswered = useRoomStore((s) => s.hasAnswered);
  const submittedChoice = useRoomStore((s) => s.submittedChoice);
  const paused = useRoomStore((s) => s.paused);
  const remainingMsWhenPaused = useRoomStore((s) => s.remainingMsWhenPaused);
  const connected = useRoomStore((s) => s.connected);

  const [ackMessage, setAckMessage] = useState<string | null>(null);
  const [imageFailed, setImageFailed] = useState(false);
  const [multiPicked, setMultiPicked] = useState<number[]>([]);
  const ackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingQuestionRef = useRef<number | null>(null);
  const lastChoiceRef = useRef<number[] | null>(null);

  const clearAckTimer = () => {
    if (ackTimerRef.current !== null) {
      clearTimeout(ackTimerRef.current);
      ackTimerRef.current = null;
    }
  };

  const remaining = useCountdownRemaining(question.endsAt, offsetMs, paused);
  const effectiveRemaining =
    paused && typeof remainingMsWhenPaused === "number" ? remainingMsWhenPaused : remaining;
  const totalMs = question.timeLimitS * 1000;

  const isMulti = question.type === "multi";
  const isTf = question.type === "tf";
  const imageSrc =
    question.type === "image" && question.imageUrl && !imageFailed
      ? resolveMediaUrl(question.imageUrl)
      : null;

  useEffect(() => {
    const socket = getSocketClient();
    const onAck = (raw: unknown) => {
      const ack = raw as Partial<AnswerAckPayload> | null;
      if (!ack || typeof ack.accepted !== "boolean") return;
      clearAckTimer();
      pendingQuestionRef.current = null;
      if (ack.accepted) {
        const state = useRoomStore.getState();
        if (!state.hasAnswered && lastChoiceRef.current && state.currentQuestion?.index === question.index) {
          state.markAnsweredLocally(lastChoiceRef.current);
        }
        setAckMessage(null);
        return;
      }
      if (ack.reason === "duplicate") return;

      // Rejected or unacknowledged attempts release the optimistic lock so the
      // player can retry (or see the closed state) instead of getting stuck.
      useRoomStore.getState().clearAnsweredLocally();
      if (ack.reason === "late" || ack.reason === "invalid_phase") {
        setAckMessage("Too slow - this one just closed!");
      } else if (ack.reason === "spectator") {
        setAckMessage("Spectators can't answer this one.");
      } else if (ack.reason === "not_in_room") {
        setAckMessage("Your seat slipped - hold tight while we reconnect.");
      } else if (ack.reason === "server_error") {
        setAckMessage("That answer didn't reach the server. Tap to try again.");
      } else {
        setAckMessage("That answer didn't lock in. Tap to try again.");
      }
    };
    socket.on(SOCKET_EVENTS.ANSWER_ACK, onAck);
    return () => {
      socket.off(SOCKET_EVENTS.ANSWER_ACK, onAck);
      clearAckTimer();
    };
  }, []);

  const selectedIndices = hasAnswered ? (submittedChoice ?? []) : isMulti ? multiPicked : [];

  const submitChoice = (choice: number[]) => {
    if (hasAnswered || paused || !connected || choice.length === 0) return;
    const sorted = Array.from(new Set(choice)).sort((a, b) => a - b);
    clearAckTimer();
    pendingQuestionRef.current = question.index;
    lastChoiceRef.current = sorted;
    ackTimerRef.current = setTimeout(() => {
      ackTimerRef.current = null;
      if (pendingQuestionRef.current !== question.index) return;
      pendingQuestionRef.current = null;
      const state = useRoomStore.getState();
      if (state.currentQuestion?.index !== question.index) return;
      state.clearAnsweredLocally();
      if (state.connected) {
        setAckMessage("That answer didn't get through. Tap to try again.");
      }
    }, 5000);
    useRoomStore.getState().markAnsweredLocally(sorted);
    sound.play("answer-lock", 0.75);
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      try {
        navigator.vibrate(30);
      } catch {
        // Haptics can be blocked by browser policies - ignore
      }
    }
    getSocketClient().emit(SOCKET_EVENTS.ANSWER_SUBMIT, {
      questionIndex: question.index,
      choice: sorted,
    });
  };

  const handleSelect = (idx: number) => {
    if (hasAnswered || paused || !connected) return;
    if (isMulti) {
      setMultiPicked((prev) =>
        prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx].sort((a, b) => a - b),
      );
      sound.play("countdown-tick", 0.3);
      return;
    }
    submitChoice([idx]);
  };

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col px-4 py-4 pb-6 text-ink">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="sun" tilt={-2}>
            Question {question.index + 1} of {question.total}
          </Badge>
          {isMulti ? (
            <Badge tone="sky" tilt={1}>
              Pick all that apply
            </Badge>
          ) : null}
          {isTf ? (
            <Badge tone="hot-pink" tilt={1}>
              True or False
            </Badge>
          ) : null}
          {question.type === "image" ? (
            <Badge tone="lime" tilt={1}>
              Picture Round
            </Badge>
          ) : null}
        </div>
        {paused ? <Badge tone="wrong">Paused</Badge> : null}
      </header>

      <div className="mt-3">
        <TimerBar remainingMs={effectiveRemaining} totalMs={totalMs} />
      </div>

      <section className="mt-4">
        <QuestionBubble tone={bubbleToneFor(question.index)} compact>
          <motion.h1
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={reduced ? { duration: 0.16 } : SPRING_BOUNCY}
            className="text-center font-display text-2xl leading-snug font-extrabold break-words text-[#fff7e8] drop-shadow-[0_2px_0_rgba(40,10,70,0.35)] sm:text-3xl"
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
                className="max-h-40 -rotate-1 rounded-[0.9rem_1.2rem_0.85rem_1.25rem/1.15rem_0.85rem_1.25rem_0.95rem] border-[2.5px] border-[#fff4dc] bg-[#1a1238] object-contain shadow-[3px_4px_0_rgba(10,4,22,0.4)]"
              />
            </div>
          ) : null}
        </QuestionBubble>
      </section>

      <section className={cn("mt-2 flex flex-1 flex-col justify-center gap-3", isTf && "gap-4")}>
        {question.options.map((option, idx) => {
          const isPicked = selectedIndices.includes(idx);
          const lockedOther = !isMulti && hasAnswered && !isPicked;
          const interactive = !hasAnswered && connected && !paused;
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
                compact={!isTf}
                selected={isPicked}
                lockedOther={lockedOther}
                multiSelect={isMulti}
                disabled={!interactive}
                onSelect={interactive ? () => handleSelect(idx) : undefined}
                className={isTf ? "min-h-32 rounded-3xl text-2xl md:text-3xl" : "min-h-[4.6rem]"}
              />
            </motion.div>
          );
        })}
      </section>

      <footer className="mt-4 min-h-24" aria-live="polite">
        <AnimatePresence mode="wait">
          {hasAnswered ? (
            <motion.div
              key="locked-in"
              initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.9, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={reduced ? { duration: 0.14 } : SPRING_BOUNCY}
              className="flex -rotate-1 items-center justify-center gap-3 rounded-[1.4rem_1.8rem_1.5rem_1.9rem/1.7rem_1.3rem_1.9rem_1.5rem] border-[2.5px] border-[#fff4dc] bg-[linear-gradient(135deg,#bef264,#34d399)] px-4 py-3 text-[#10291c] shadow-[0_5px_0_rgba(10,4,22,0.4)]"
            >
              <LottieSlot name="loading-dots" size={40} />
              <div className="text-left">
                <p className="font-display text-xl leading-none font-extrabold">
                  Locked in! Waiting…
                </p>
                <p className="mt-1 text-sm font-bold text-[#10291c]/75">
                  Fingers crossed - the reveal is coming.
                </p>
              </div>
            </motion.div>
          ) : isMulti ? (
            <motion.div
              key="multi-submit"
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-display text-base font-bold text-[#fff4dc]/85">
                  {connected
                    ? multiPicked.length > 0
                      ? `${multiPicked.length} pick${multiPicked.length === 1 ? "" : "s"} ready - no changing after you lock it.`
                      : "Tap every right answer, then lock it in."
                    : "Reconnecting - hang tight before you tap!"}
                </p>
                <span className="paper-card rotate-1 px-2.5 py-1 font-mono text-xs font-bold">
                  {multiPicked.length} picked
                </span>
              </div>
              <Button
                variant="primary"
                size="xl"
                className="min-h-16 w-full"
                disabled={multiPicked.length === 0 || !connected || paused}
                onClick={() => submitChoice(multiPicked)}
              >
                <Check className="h-6 w-6" strokeWidth={3} />
                Lock It In
              </Button>
              {ackMessage ? (
                <p
                  role="alert"
                  className="rounded-[1.2rem_1.6rem_1.15rem_1.65rem/1.5rem_1.1rem_1.65rem_1.25rem] border-[2.5px] border-[#2b1947] bg-[#ff8fa3] px-4 py-2.5 text-center font-display text-base font-extrabold text-[#3d0a1c] shadow-[3px_4px_0_rgba(10,4,22,0.4)]"
                >
                  {ackMessage}
                </p>
              ) : null}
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
                  "rounded-[1.2rem_1.6rem_1.3rem_1.7rem/1.5rem_1.2rem_1.7rem_1.3rem] border-2 border-solid px-4 py-3 text-center font-display text-base font-bold",
                  !connected
                    ? "border-[#fde047]/70 bg-[#fde047]/15 text-[#fde047]"
                    : "border-[#fff4dc]/35 text-[#fff4dc]/80",
                )}
              >
                {connected
                  ? "Tap an answer - it locks the second you do."
                  : "Reconnecting - hang tight before you tap!"}
              </p>
              {ackMessage ? (
                <p
                  role="alert"
                  className="rounded-[1.2rem_1.6rem_1.15rem_1.65rem/1.5rem_1.1rem_1.65rem_1.25rem] border-[2.5px] border-[#2b1947] bg-[#ff8fa3] px-4 py-2.5 text-center font-display text-base font-extrabold text-[#3d0a1c] shadow-[3px_4px_0_rgba(10,4,22,0.4)]"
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
