"use client";

import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { Check, Smartphone } from "lucide-react";
import { AnswerTile } from "@/components/game/AnswerTile";
import { TimerBar } from "@/components/game/TimerBar";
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
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <Badge tone="hot-pink" tilt={-2}>
          <Smartphone className="h-3.5 w-3.5" strokeWidth={2.75} />
          Preview as player
        </Badge>
        {totalQuestions > 1 ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onPrev}
              aria-label="Preview previous question"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border-2 border-ink bg-paper font-mono text-sm font-bold"
            >
              ‹
            </button>
            <span className="font-mono text-xs font-bold">
              {questionIndex + 1}/{totalQuestions}
            </span>
            <button
              type="button"
              onClick={onNext}
              aria-label="Preview next question"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border-2 border-ink bg-paper font-mono text-sm font-bold"
            >
              ›
            </button>
          </div>
        ) : null}
      </div>

      <div
        className="rounded-[28px] border-4 border-ink bg-ink p-2.5"
        style={{ boxShadow: "8px 8px 0px var(--ink)" }}
      >
        <div className="overflow-hidden rounded-[18px] border-4 border-ink bg-paper">
          <div className="flex items-center justify-between gap-2 border-b-4 border-ink bg-violet px-3.5 py-2.5 text-paper">
            <span className="truncate font-display text-base tracking-wide">
              {title.trim() || "Untitled Quiz"}
            </span>
            <span className="shrink-0 rounded-full border-2 border-paper px-2 py-0.5 font-mono text-[10px] font-bold">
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
                  className="max-h-28 rounded-lg border-[3px] border-ink bg-white object-contain"
                  style={{ boxShadow: "4px 4px 0px var(--ink)" }}
                />
              </div>
            ) : isImage ? (
              <div className="rounded-lg border-[3px] border-dashed border-ink/40 p-3 text-center text-xs font-bold text-ink/55">
                Upload an image to see it flip in here.
              </div>
            ) : null}

            <motion.div
              key={question?.id ?? "empty"}
              initial={{ opacity: 0, y: 10, rotate: -1 }}
              animate={{ opacity: 1, y: 0, rotate: 0 }}
              transition={{ type: "spring", stiffness: 400, damping: 24 }}
              className="rounded-xl border-[3px] border-ink bg-sun px-3.5 py-3"
              style={{ boxShadow: "4px 4px 0px var(--ink)" }}
            >
              <p className="font-display text-lg leading-snug break-words text-ink">
                {question?.text.trim() || "Your big question will slam in right here."}
              </p>
            </motion.div>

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
                  />
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2 border-t-[3px] border-dashed border-ink/30 pt-2.5 text-xs font-bold text-ink/70">
              <span>{statusCopy}</span>
              <Check className="h-4 w-4 shrink-0 text-correct" strokeWidth={3} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
