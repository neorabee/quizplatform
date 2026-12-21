"use client";

import { useRef, useState } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { motion } from "motion/react";
import {
  Check,
  CircleDot,
  Clock,
  GripVertical,
  Image as ImageIcon,
  ListChecks,
  Plus,
  ToggleLeft,
  Trash2,
  X,
} from "lucide-react";
import { AnswerShapeIcon } from "@/components/fx/FloatingShapes";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { uploadImage } from "@/lib/api";
import { cn } from "@/lib/cn";
import { resolveMediaUrl } from "@/lib/media";
import { sound } from "@/lib/sound";

export type DraftQuestionType = "mcq" | "tf" | "multi" | "image";

export interface DraftQuestion {
  id: string;
  type: DraftQuestionType;
  text: string;
  options: string[];
  correctIndices: number[];
  timeLimitS: number;
  imageUrl: string | null;
}

const OPTION_STYLES = [
  {
    shape: "triangle" as const,
    bg: "bg-hot-pink text-paper",
    shapeFill: "text-paper",
    letter: "A",
  },
  {
    shape: "diamond" as const,
    bg: "bg-sky text-ink",
    shapeFill: "text-paper",
    letter: "B",
  },
  {
    shape: "circle" as const,
    bg: "bg-sun text-ink",
    shapeFill: "text-paper",
    letter: "C",
  },
  {
    shape: "square" as const,
    bg: "bg-lime text-ink",
    shapeFill: "text-paper",
    letter: "D",
  },
];

const CARD_BADGE_TONES = ["hot-pink", "sky", "sun", "lime", "tangerine", "violet"] as const;

const TYPE_OPTIONS: Array<{
  value: DraftQuestionType;
  label: string;
  icon: React.ReactNode;
}> = [
  { value: "mcq", label: "MCQ", icon: <CircleDot className="h-3.5 w-3.5" strokeWidth={2.75} /> },
  {
    value: "tf",
    label: "True / False",
    icon: <ToggleLeft className="h-3.5 w-3.5" strokeWidth={2.75} />,
  },
  {
    value: "multi",
    label: "Multi-select",
    icon: <ListChecks className="h-3.5 w-3.5" strokeWidth={2.75} />,
  },
  {
    value: "image",
    label: "Image",
    icon: <ImageIcon className="h-3.5 w-3.5" strokeWidth={2.75} />,
  },
];

export interface QuestionEditorCardProps {
  question: DraftQuestion;
  index: number;
  canDelete: boolean;
  highlightEmpty: boolean;
  onFocusCard: () => void;
  onChange: (patch: Partial<DraftQuestion>) => void;
  onDelete: () => void;
}

export function QuestionEditorCard({
  question,
  index,
  canDelete,
  highlightEmpty,
  onFocusCard,
  onChange,
  onDelete,
}: QuestionEditorCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: question.id,
  });

  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [imageBroken, setImageBroken] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 30 : undefined,
    position: "relative",
  };

  const badgeTone = CARD_BADGE_TONES[index % CARD_BADGE_TONES.length] ?? "sun";
  const isTrueFalse = question.type === "tf";
  const isMulti = question.type === "multi";
  const isImage = question.type === "image";

  const sortedCorrect = [...question.correctIndices].sort((a, b) => a - b);
  const correctLetters =
    sortedCorrect
      .map((idx) => OPTION_STYLES[idx % 4]?.letter ?? "A")
      .filter(Boolean)
      .join(" + ") || "—";

  const setOption = (optIdx: number, value: string) => {
    const next = question.options.map((opt, i) => (i === optIdx ? value : opt));
    onChange({ options: next });
  };

  const removeOption = (optIdx: number) => {
    if (question.options.length <= 2 || isTrueFalse) return;
    const nextOptions = question.options.filter((_, i) => i !== optIdx);
    const remapped = question.correctIndices
      .filter((i) => i !== optIdx)
      .map((i) => (i > optIdx ? i - 1 : i))
      .filter((i) => i >= 0 && i < nextOptions.length);
    const nextCorrect = remapped.length > 0 ? remapped : [0];
    onChange({
      options: nextOptions,
      correctIndices: isMulti ? nextCorrect : [nextCorrect[0] ?? 0],
    });
  };

  const addOption = () => {
    if (question.options.length >= 4 || isTrueFalse) return;
    onChange({ options: [...question.options, ""] });
  };

  const handleCorrectClick = (optIdx: number) => {
    if (isMulti) {
      const already = question.correctIndices.includes(optIdx);
      if (already) {
        if (question.correctIndices.length <= 1) return;
        onChange({ correctIndices: question.correctIndices.filter((i) => i !== optIdx) });
      } else {
        onChange({
          correctIndices: [...question.correctIndices, optIdx].sort((a, b) => a - b),
        });
      }
    } else {
      onChange({ correctIndices: [optIdx] });
    }
  };

  const handleTypeChange = (nextType: DraftQuestionType) => {
    if (nextType === question.type) return;
    if (nextType === "tf") {
      onChange({
        type: "tf",
        options: ["True", "False"],
        correctIndices: [0],
        imageUrl: question.imageUrl ?? null,
      });
      return;
    }
    if (question.type === "tf") {
      onChange({
        type: nextType,
        options: ["", "", "", ""],
        correctIndices: [0],
        imageUrl: question.imageUrl ?? null,
      });
      return;
    }
    onChange({
      type: nextType,
      correctIndices:
        question.type === "multi" ? [question.correctIndices[0] ?? 0] : question.correctIndices,
      imageUrl: question.imageUrl ?? null,
    });
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setUploadError(null);
    if (!file.type.startsWith("image/")) {
      setUploadError("Pick an image file (PNG, JPG, WEBP, or GIF).");
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setUploadError("That picture's over 4MB — shrink it a bit?");
      return;
    }
    setUploading(true);
    try {
      const url = await uploadImage(file);
      setImageBroken(false);
      onChange({ imageUrl: url });
      sound.play("join-pop", 0.4);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Couldn't upload that image.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div ref={setNodeRef} style={style}>
      <motion.div
        layout
        initial={{ opacity: 0, scale: 0.92, y: 14 }}
        animate={{
          opacity: isDragging ? 0.92 : 1,
          scale: isDragging ? 1.015 : 1,
          y: 0,
          rotate: isDragging ? 0.6 : 0,
        }}
        exit={{ opacity: 0, scale: 0.9, y: -10 }}
        transition={{ type: "spring", stiffness: 420, damping: 24 }}
        onFocusCapture={onFocusCard}
        style={{ boxShadow: "6px 6px 0px var(--ink)" }}
        className={cn(
          "rounded-2xl border-4 border-ink bg-paper p-4 md:p-6",
          isDragging && "ring-4 ring-sun",
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              {...attributes}
              {...listeners}
              aria-label={`Drag to reorder question ${index + 1}`}
              className="flex h-11 w-11 cursor-grab touch-none items-center justify-center rounded-xl border-[3px] border-ink bg-sun text-ink active:cursor-grabbing active:translate-x-0.5 active:translate-y-0.5"
              style={{ boxShadow: "3px 3px 0px var(--ink)" }}
            >
              <GripVertical className="h-5 w-5" strokeWidth={2.75} />
            </button>
            <Badge tone={badgeTone} tilt={index % 2 === 0 ? -2 : 2}>
              Q{index + 1}
            </Badge>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border-[3px] border-ink bg-sky px-3 py-1.5 font-mono text-xs font-bold text-ink">
              <Clock className="h-4 w-4" strokeWidth={2.75} />
              {question.timeLimitS}s
            </span>
            <button
              type="button"
              onClick={onDelete}
              disabled={!canDelete}
              aria-label={`Delete question ${index + 1}`}
              title={canDelete ? "Delete question" : "Keep at least one question"}
              className={cn(
                "flex h-11 w-11 items-center justify-center rounded-xl border-[3px] border-ink transition-colors",
                canDelete
                  ? "cursor-pointer bg-wrong text-paper hover:bg-hot-pink active:translate-x-0.5 active:translate-y-0.5"
                  : "cursor-not-allowed bg-paper text-ink/35",
              )}
              style={{ boxShadow: canDelete ? "3px 3px 0px var(--ink)" : "none" }}
            >
              <Trash2 className="h-5 w-5" strokeWidth={2.75} />
            </button>
          </div>
        </div>

        <div className="mt-4">
          <p className="mb-1.5 font-display text-sm tracking-wider text-ink uppercase">
            Question format
          </p>
          <div
            className="flex flex-wrap gap-2"
            role="group"
            aria-label={`Question ${index + 1} format`}
          >
            {TYPE_OPTIONS.map((option) => {
              const active = question.type === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleTypeChange(option.value)}
                  className={cn(
                    "inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border-[3px] border-ink px-3 py-1.5 font-display text-xs tracking-wide uppercase transition-colors",
                    active
                      ? "bg-ink text-paper"
                      : "bg-paper text-ink hover:bg-sun active:translate-x-0.5 active:translate-y-0.5",
                  )}
                  style={{ boxShadow: active ? "none" : "3px 3px 0px var(--ink)" }}
                >
                  {option.icon}
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4">
          <label
            htmlFor={`question-text-${question.id}`}
            className="mb-1.5 block font-display text-sm tracking-wider text-ink uppercase"
          >
            The big question
          </label>
          <textarea
            id={`question-text-${question.id}`}
            rows={2}
            value={question.text}
            onChange={(e) => onChange({ text: e.target.value })}
            placeholder={
              isTrueFalse
                ? "State a bold claim — true or false?"
                : "Ask something that splits the room…"
            }
            className={cn(
              "w-full resize-y rounded-xl border-[3.5px] border-ink bg-white px-4 py-3 font-display text-xl leading-snug text-ink placeholder:font-sans placeholder:text-base placeholder:font-bold placeholder:text-ink/40 md:text-2xl",
              "focus:outline-3 focus:outline-offset-2 focus:outline-violet",
              highlightEmpty && !question.text.trim() && "ring-4 ring-wrong",
            )}
            style={{ boxShadow: "5px 5px 0px var(--ink)" }}
          />
        </div>

        {isImage ? (
          <div className="mt-4 rounded-xl border-[3px] border-ink bg-sky/25 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor={`image-upload-${question.id}`}
                className="font-display text-sm tracking-wider text-ink uppercase"
              >
                Question image
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  id={`image-upload-${question.id}`}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="sr-only"
                  onChange={(e) => void handleFileChange(e)}
                  disabled={uploading}
                  aria-label="Upload question image"
                />
                <Button
                  variant="sun"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                >
                  <ImageIcon className="h-4 w-4" strokeWidth={2.75} />
                  {uploading ? "Uploading…" : question.imageUrl ? "Replace Image" : "Upload Image"}
                </Button>
                {question.imageUrl ? (
                  <Button
                    variant="paper"
                    size="sm"
                    onClick={() => {
                      onChange({ imageUrl: null });
                      setImageBroken(false);
                      setUploadError(null);
                    }}
                    disabled={uploading}
                  >
                    Remove
                  </Button>
                ) : null}
              </div>
            </div>

            {question.imageUrl && !imageBroken ? (
              <div className="mt-3 flex justify-center rounded-xl border-[3px] border-ink bg-white p-2">
                <img
                  src={resolveMediaUrl(question.imageUrl) ?? ""}
                  alt="Question preview"
                  className="max-h-44 rounded-lg object-contain"
                  onError={() => setImageBroken(true)}
                />
              </div>
            ) : (
              <p
                className={cn(
                  "mt-2 text-sm font-bold",
                  highlightEmpty && !question.imageUrl ? "text-wrong" : "text-ink/65",
                )}
              >
                {imageBroken
                  ? "That image couldn't load — try uploading it again."
                  : uploadError
                    ? uploadError
                    : highlightEmpty && !question.imageUrl
                      ? "Upload an image for this question."
                      : "PNG, JPG, WEBP, or GIF up to 4MB."}
              </p>
            )}
            {uploadError && question.imageUrl && !imageBroken ? (
              <p className="mt-2 text-sm font-bold text-wrong">{uploadError}</p>
            ) : null}
          </div>
        ) : null}

        <div className="mt-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-display text-sm tracking-wider text-ink uppercase">
              {isTrueFalse
                ? "Tap a side to mark the right answer"
                : isMulti
                  ? "Tap all the right answers"
                  : "Answer slots — tap a shape to mark the right one"}
            </p>
            <Badge tone="lime" tilt={1}>
              <Check className="h-3.5 w-3.5" strokeWidth={3} />
              Right: {correctLetters}
            </Badge>
          </div>

          {question.options.map((opt, optIdx) => {
            const styleMeta = OPTION_STYLES[optIdx % 4] ?? OPTION_STYLES[0]!;
            const isCorrect = question.correctIndices.includes(optIdx);
            const emptyAndHighlighted = highlightEmpty && !opt.trim();

            return (
              <div key={optIdx} className="flex items-center gap-2 sm:gap-3">
                <button
                  type="button"
                  onClick={() => handleCorrectClick(optIdx)}
                  aria-pressed={isCorrect}
                  aria-label={
                    isCorrect
                      ? `Answer ${styleMeta.letter} is marked correct`
                      : `Mark answer ${styleMeta.letter} as correct`
                  }
                  title={
                    isCorrect
                      ? isMulti
                        ? "Click to unmark"
                        : "Correct answer!"
                      : "Mark as correct"
                  }
                  className={cn(
                    "relative flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-xl border-[3.5px] border-ink transition-transform active:translate-x-0.5 active:translate-y-0.5 sm:h-14 sm:w-14",
                    isCorrect
                      ? "bg-correct text-ink ring-4 ring-ink"
                      : `${styleMeta.bg} ${styleMeta.shapeFill} hover:-translate-y-0.5`,
                  )}
                  style={{ boxShadow: "4px 4px 0px var(--ink)" }}
                >
                  {isCorrect ? (
                    <Check className="h-6 w-6" strokeWidth={3.25} />
                  ) : (
                    <AnswerShapeIcon shape={styleMeta.shape} className="h-6 w-6 sm:h-7 sm:w-7" />
                  )}
                  <span className="pointer-events-none absolute -top-2 -left-2 flex h-5 w-5 items-center justify-center rounded-full border-2 border-ink bg-paper font-mono text-[10px] font-bold text-ink">
                    {styleMeta.letter}
                  </span>
                </button>

                <input
                  type="text"
                  value={opt}
                  onChange={(e) => setOption(optIdx, e.target.value)}
                  readOnly={isTrueFalse}
                  maxLength={140}
                  aria-label={`Answer ${styleMeta.letter} text`}
                  placeholder={`Type answer ${styleMeta.letter}…`}
                  className={cn(
                    "min-h-12 min-w-0 flex-1 rounded-xl border-[3.5px] border-ink px-4 py-2.5 text-base font-bold text-ink placeholder:font-medium placeholder:text-ink/40 sm:text-lg",
                    "focus:outline-3 focus:outline-offset-2 focus:outline-violet",
                    isTrueFalse ? "bg-paper/70 text-center font-display text-xl" : "bg-white",
                    emptyAndHighlighted && "ring-4 ring-wrong",
                  )}
                  style={{ boxShadow: "4px 4px 0px var(--ink)" }}
                />

                {question.options.length > 2 && !isTrueFalse ? (
                  <button
                    type="button"
                    onClick={() => removeOption(optIdx)}
                    aria-label={`Remove answer ${styleMeta.letter}`}
                    title="Remove this answer slot"
                    className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border-[3px] border-ink bg-paper text-ink transition-colors hover:bg-wrong hover:text-paper active:translate-x-0.5 active:translate-y-0.5"
                    style={{ boxShadow: "3px 3px 0px var(--ink)" }}
                  >
                    <X className="h-5 w-5" strokeWidth={3} />
                  </button>
                ) : null}
              </div>
            );
          })}

          {!isTrueFalse && question.options.length < 4 ? (
            <Button variant="paper" size="sm" onClick={addOption} className="mt-1" pill>
              <Plus className="h-4 w-4" strokeWidth={3} />
              Add answer slot ({question.options.length}/4)
            </Button>
          ) : null}
        </div>

        <div className="mt-5 rounded-xl border-[3px] border-ink bg-sky/25 p-3.5 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor={`timer-${question.id}`}
              className="font-display text-sm tracking-wider text-ink uppercase"
            >
              Answer clock
            </label>
            <span className="rounded-lg border-[3px] border-ink bg-sun px-2.5 py-0.5 font-mono text-base font-extrabold text-ink">
              {question.timeLimitS}s
            </span>
          </div>
          <input
            id={`timer-${question.id}`}
            type="range"
            min={5}
            max={120}
            step={5}
            value={question.timeLimitS}
            onChange={(e) => onChange({ timeLimitS: Number(e.target.value) || 20 })}
            aria-label={`Time limit for question ${index + 1} in seconds`}
            className="mt-3 h-3 w-full cursor-pointer accent-hot-pink"
          />
          <div className="mt-1 flex justify-between font-mono text-[11px] font-bold text-ink/70">
            <span>5s lightning</span>
            <span>60s</span>
            <span>120s slow roast</span>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
