"use client";

import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { Check, Smartphone } from "lucide-react";
import { AnswerTile } from "@/components/game/AnswerTile";
import { TimerBar } from "@/components/game/TimerBar";
import { QuestionBubble, bubbleToneFor } from "@/components/game/QuestionBubble";
import { Badge } from "@/components/ui/Badge";
import { resolveMediaUrl } from "@/lib/media";
import type { DraftQuestion } from "./QuestionEditorCard";

const FALLBACK_LABELS = ["Answer A", "Answer B", "Answer C", "Answer D"];

const TYPE_TAGS: Record<DraftQuestion["type"], string> = {
  mcq: "MCQ",
  tf: "TRUE / FALSE",
  multi: "MULTI-SELECT",
  image: "PICTURE",
};

export function QuizPreviewCard({
  title,
  question,
  questionIndex,
  totalQuestions,
  onPrev,
  onNext,
}: {
  title: string;
  question: DraftQuestion | null;
  questionIndex: number;
  totalQuestions: number;
  onPrev: () => void;
  onNext: () => void;
}) {
  const [picked, setPicked] = useState<number[]>([]);
  const [imageBroken, setImageBroken] = useState(false);

  useEffect(() => {
    setPicked([]);
  }, [question?.id, question?.type]);

  useEffect(() => {
    setImageBroken(false);
  }, [question?.imageUrl]);

  const timeLimitS = question?.timeLimitS ?? 20;
  const isMulti = question?.type === "multi";
  const isImage = question?.type === "image";
  const options = question && question.options.length >= 2 ? question.options : ["", "", "", ""];
  const imageSrc = question?.imageUrl ? resolveMediaUrl(question.imageUrl) : null;

  const togglePick = (idx: number) => {
    if (isMulti) {
      setPicked((prev) =>
        prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx].sort((a, b) => a - b),
      );
    } else {
      setPicked([idx]);
    }
  };

  const statusCopy =
    picked.length > 0
      ? isMulti
        ? `Locked in ${picked.length} pick${picked.length === 1 ? "" : "s"} — hit Lock It In.`
        : "Locked in! Waiting for the host…"
      : isMulti
        ? "Tap every right answer — then Lock It In."
        : "Tap an answer — this is what players see.";

  return (
    <div className="space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <Badge tone="hot-pink" tilt={-2}>
          <Smartphone className="h-3.5 w-3.5" strokeWidth={2.9} />
          Preview as player
        </Badge>
        {totalQuestions > 1 ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onPrev}
              aria-label="Preview previous question"
              className="flex h-9 w-9 -rotate-2 cursor-pointer items-center justify-center rounded-[0.7rem_0.9rem_0.65rem_0.95rem/0.85rem_0.65rem_0.95rem_0.75rem] border-2 border-[#2b1947] bg-[#fff4dc] font-display text-lg font-extrabold text-[#2b1947] shadow-[2px_2px_0_rgba(10,4,22,0.35)]"
            >
              ‹
            </button>
            <span className="font-mono text-sm font-bold text-[#fff4dc]">
              {questionIndex + 1}/{totalQuestions}
            </span>
            <button
              type="button"
              onClick={onNext}
              aria-label="Preview next question"
              className="flex h-9 w-9 rotate-2 cursor-pointer items-center justify-center rounded-[0.7rem_0.9rem_0.65rem_0.95rem/0.85rem_0.65rem_0.95rem_0.75rem] border-2 border-[#2b1947] bg-[#fff4dc] font-display text-lg font-extrabold text-[#2b1947] shadow-[2px_2px_0_rgba(10,4,22,0.35)]"
            >
              ›
            </button>
          </div>
        ) : null}
      </div>

      <div className="relative rotate-[-0.6deg] rounded-[2rem_2.4rem_2.1rem_2.6rem/2.3rem_2rem_2.6rem_2.2rem] border-[2.5px] border-[#fff4dc] bg-[#24143f] p-2.5 shadow-[0_8px_0_rgba(10,4,22,0.42)]">
        <span aria-hidden="true" className="tape -top-2.5 left-1/2 -ml-8 !w-16 !bg-[#fde047]/85" />
        <div className="overflow-hidden rounded-[1.6rem_2rem_1.7rem_2.2rem/2rem_1.6rem_2.2rem_1.8rem] border-2 border-dashed border-white/20 bg-[radial-gradient(95%_70%_at_50%_0%,#4c1d95_0%,#24143f_52%,#120c2a_100%)]">
          <div className="flex items-center justify-between gap-2 border-b-2 border-dashed border-white/20 bg-[linear-gradient(120deg,#6d28d9_0%,#be185d_100%)] px-3.5 py-2.5 text-white">
            <span className="truncate font-display text-lg font-extrabold">
              {title.trim() || "Untitled Quiz"}
            </span>
            <span className="paper-card shrink-0 rotate-2 px-2 py-0.5 font-mono text-[10px] font-bold">
              {question ? TYPE_TAGS[question.type] : "LIVE MOCK"}
            </span>
          </div>

          <div className="space-y-4 p-4">
            <TimerBar remainingMs={timeLimitS * 1000} totalMs={timeLimitS * 1000} />

            {isImage && imageSrc && !imageBroken ? (
              <div className="flex justify-center" style={{ perspective: 800 }}>
                <motion.img
                  key={imageSrc}
                  src={imageSrc}
                  alt="Question preview"
                  initial={{ opacity: 0, rotateY: -75 }}
                  animate={{ opacity: 1, rotateY: 0 }}
                  transition={{ type: "spring", stiffness: 360, damping: 24 }}
                  onError={() => setImageBroken(true)}
                  className="max-h-28 -rotate-1 rounded-[0.8rem_1.1rem_0.75rem_1.15rem/1.05rem_0.75rem_1.15rem_0.85rem] border-[2.5px] border-[#fff4dc] bg-[#1a1238] object-contain shadow-[3px_3px_0_rgba(10,4,22,0.4)]"
                />
              </div>
            ) : isImage ? (
              <div className="rounded-[1rem_1.3rem_0.95rem_1.35rem/1.25rem_0.95rem_1.35rem_1.05rem] border-2 border-dashed border-[#fff4dc]/35 p-3 text-center font-display text-sm font-bold text-[#fff4dc]/75">
                Upload an image to see it flip in here.
              </div>
            ) : null}

            <QuestionBubble tone={bubbleToneFor(questionIndex)} compact className="mb-6">
              <motion.p
                key={question?.id ?? "empty"}
                initial={{ opacity: 0, y: 10, rotate: -1 }}
                animate={{ opacity: 1, y: 0, rotate: 0 }}
                transition={{ type: "spring", stiffness: 400, damping: 24 }}
                className="text-center font-display text-lg leading-snug font-extrabold break-words text-[#fff7e8] drop-shadow-[0_2px_0_rgba(40,10,70,0.35)]"
              >
                {question?.text.trim() || "Your big question will slam in right here."}
              </motion.p>
            </QuestionBubble>

            <div className="grid grid-cols-1 gap-2.5">
              {options.map((opt, idx) => {
                const label = opt.trim() || FALLBACK_LABELS[idx] || `Answer ${idx + 1}`;
                const isPicked = picked.includes(idx);
                return (
                  <AnswerTile
                    key={idx}
                    index={idx}
                    label={label}
                    selected={isPicked}
                    lockedOther={!isMulti && picked.length > 0 && !isPicked}
                    multiSelect={isMulti}
                    compact
                    onSelect={() => togglePick(idx)}
                    className="min-h-15 rounded-[1.4rem_1.8rem_1.5rem_1.9rem/1.7rem_1.3rem_1.9rem_1.5rem] px-3.5 py-2.5"
                  />
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2 border-t-2 border-dashed border-white/20 pt-2.5 font-display text-xs font-bold text-[#fff4dc]/85">
              <span>{statusCopy}</span>
              <Check className="h-4 w-4 shrink-0 text-[#6ee7b7]" strokeWidth={3.2} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
