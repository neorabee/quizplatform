"use client";

import { motion } from "motion/react";
import { Calendar, Eye, Globe, Heart, Rocket, X } from "lucide-react";
import type { PublicQuizDetail } from "@quizblast/shared";
import { genreLabel, quizTypeLabel } from "@/lib/quizCatalog";
import { useReducedMotionPreference } from "@/lib/motion";
import { useDialogFocusTrap } from "@/lib/useDialogFocusTrap";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { LottieSlot } from "@/components/fx/LottieSlot";

export interface PublicQuizPreviewProps {
  detail: PublicQuizDetail | null;
  loading: boolean;
  error: string | null;
  liking: boolean;
  hosting: boolean;
  copying: boolean;
  onClose: () => void;
  onToggleLike: () => void;
  onHost: () => void;
  onCopy: () => void;
}

function formatPublished(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Recently published";
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export function PublicQuizPreview({
  detail,
  loading,
  error,
  liking,
  hosting,
  copying,
  onClose,
  onToggleLike,
  onHost,
  onCopy,
}: PublicQuizPreviewProps) {
  const reduced = useReducedMotionPreference();
  const dialogRef = useDialogFocusTrap<HTMLDivElement>(true, onClose);
  const partial = Boolean(detail && detail.questions.length === 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close quiz preview"
        tabIndex={-1}
        className="absolute inset-0 cursor-default bg-[#05030d]/80 backdrop-blur-sm"
        onClick={onClose}
      />
      <motion.div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={detail ? "public-preview-title" : undefined}
        aria-label={detail ? undefined : "Public quiz preview"}
        initial={reduced ? { opacity: 0 } : { opacity: 0, y: 18, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={reduced ? { duration: 0.14 } : { type: "spring", stiffness: 360, damping: 26 }}
        className="relative z-10 max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-[1.6rem_2rem_1.7rem_2.1rem/1.9rem_1.6rem_2.1rem_1.8rem] border-[2.5px] border-[#fff4dc] bg-[radial-gradient(95%_80%_at_50%_0%,#3a2470_0%,#1b123c_55%,#100a26_100%)] p-5 text-[#fff7e8] shadow-[0_10px_0_rgba(10,4,22,0.42),0_34px_70px_-26px_rgba(0,0,0,0.9)] md:p-7"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {detail ? (
              <>
                <Badge tone="lime" tilt={-1}>
                  {quizTypeLabel(detail.quizType)}
                </Badge>
                <Badge tone="sun" tilt={1}>
                  {genreLabel(detail.genre)}
                </Badge>
              </>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-[0.8rem_1.05rem_0.75rem_1.1rem/1rem_0.75rem_1.1rem_0.85rem] border-2 border-[#2b1947] bg-[#fff4dc] text-[#24143f] shadow-[2px_3px_0_rgba(10,4,22,0.35)] transition-transform hover:rotate-2"
          >
            <X className="h-5 w-5" strokeWidth={3} />
          </button>
        </div>

        {loading ? (
          <div className="flex min-h-64 flex-col items-center justify-center gap-3 py-10">
            <LottieSlot name="loading-dots" size={64} />
            <p className="font-display text-2xl font-extrabold">Opening quiz preview…</p>
          </div>
        ) : error ? (
          <div
            role="alert"
            className="mt-5 rounded-[1.1rem_1.4rem_1.05rem_1.45rem/1.35rem_1.05rem_1.45rem_1.15rem] border-[2.5px] border-[#2b1947] bg-[#fda4af] p-4 font-display font-extrabold text-[#3d0a1c]"
          >
            {error}
          </div>
        ) : detail ? (
          <>
            <h2
              id="public-preview-title"
              className="mt-4 font-display text-3xl leading-tight font-extrabold break-words md:text-4xl"
            >
              {detail.title}
            </h2>

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-[0.9rem_1.15rem_0.85rem_1.2rem/1.1rem_0.85rem_1.2rem_0.95rem] border-2 border-[#fff4dc]/60 bg-[#1a1238]/70 px-3 py-1 font-mono text-sm font-bold text-[#fff7e8]">
                <Eye className="h-4 w-4" strokeWidth={2.9} />
                {detail.viewCount} {detail.viewCount === 1 ? "view" : "views"}
              </span>
              {!partial ? (
                <span className="inline-flex items-center gap-1.5 rounded-[0.9rem_1.15rem_0.85rem_1.2rem/1.1rem_0.85rem_1.2rem_0.95rem] border-2 border-[#fff4dc]/60 bg-[#1a1238]/70 px-3 py-1 font-mono text-sm font-bold text-[#fff7e8]">
                  <Heart
                    className="h-4 w-4"
                    strokeWidth={2.9}
                    fill={detail.liked ? "currentColor" : "none"}
                  />
                  {detail.likeCount} {detail.likeCount === 1 ? "like" : "likes"}
                </span>
              ) : null}
              <span className="inline-flex items-center gap-1.5 rounded-[0.9rem_1.15rem_0.85rem_1.2rem/1.1rem_0.85rem_1.2rem_0.95rem] border-2 border-[#fff4dc]/60 bg-[#1a1238]/70 px-3 py-1 font-mono text-sm font-bold text-[#fff7e8]">
                <Globe className="h-4 w-4" strokeWidth={2.9} />
                {detail.questionCount} {detail.questionCount === 1 ? "question" : "questions"}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-[0.9rem_1.15rem_0.85rem_1.2rem/1.1rem_0.85rem_1.2rem_0.95rem] border-2 border-[#fff4dc]/60 bg-[#1a1238]/70 px-3 py-1 font-mono text-sm font-bold text-[#fff7e8]">
                <Calendar className="h-4 w-4" strokeWidth={2.9} />
                {formatPublished(detail.createdAt)}
              </span>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              {!partial ? (
                <Button
                  variant={detail.liked ? "primary" : "paper"}
                  size="sm"
                  onClick={onToggleLike}
                  disabled={liking}
                  aria-pressed={detail.liked}
                  aria-label={detail.liked ? `Unlike ${detail.title}` : `Like ${detail.title}`}
                >
                  <Heart
                    className="h-4 w-4"
                    strokeWidth={2.9}
                    fill={detail.liked ? "currentColor" : "none"}
                  />
                  {liking ? "Updating…" : detail.liked ? "Liked" : "Like"}
                </Button>
              ) : null}
              <Button variant="sun" size="sm" onClick={onHost} disabled={hosting || copying}>
                <Rocket className="h-4 w-4" strokeWidth={2.75} />
                {hosting ? "Opening Room…" : "Host This Quiz"}
              </Button>
              <Button variant="paper" size="sm" onClick={onCopy} disabled={copying || hosting}>
                {copying ? "Copying…" : "Copy and Edit in Crate"}
              </Button>
            </div>

            {partial ? (
              <div className="mt-5 rounded-[1.1rem_1.4rem_1.05rem_1.45rem/1.35rem_1.05rem_1.45rem_1.15rem] border-2 border-[#fff4dc]/25 bg-white/[0.045] p-4">
                <h3 className="font-display text-xl font-extrabold text-[#fff7e8]">
                  Question preview unavailable
                </h3>
                <p className="mt-1 font-sans text-sm font-semibold text-[#fff4dc]/75">
                  This server version doesn&apos;t expose full public quiz details yet. You can
                  still host or copy the quiz below.
                </p>
                {detail.previewQuestion ? (
                  <p className="mt-3 rounded-[0.9rem_1.15rem_0.85rem_1.2rem/1.1rem_0.85rem_1.2rem_0.95rem] border border-[#fff4dc]/20 bg-[#24143f]/75 px-3 py-2 font-sans text-sm font-bold text-[#fff7e8]">
                    <span className="mr-1.5 text-[#fde047]">First question:</span>
                    {detail.previewQuestion}
                  </p>
                ) : null}
              </div>
            ) : (
            <div className="mt-5">
              <h3 className="font-display text-xl font-extrabold text-[#fff7e8]">
                Question preview
              </h3>
              <p className="mt-1 font-sans text-sm font-semibold text-[#fff4dc]/70">
                Answers stay hidden until the host reveals them in a live room.
              </p>
              <ol className="mt-3 space-y-3">
                {detail.questions.map((question, idx) => (
                  <li
                    key={question.id}
                    className="rounded-[1.1rem_1.4rem_1.05rem_1.45rem/1.35rem_1.05rem_1.45rem_1.15rem] border-2 border-[#fff4dc]/20 bg-white/[0.045] p-3.5"
                  >
                    <p className="font-display text-base leading-snug font-extrabold break-words">
                      <span className="mr-1.5 text-[#fde047]">Q{idx + 1}.</span>
                      {question.text}
                    </p>
                    {question.type === "image" ? (
                      <span className="mt-2 inline-block rounded-[0.7rem_0.9rem_0.65rem_0.95rem/0.85rem_0.65rem_0.95rem_0.75rem] border-2 border-[#2b1947] bg-[#7dd3fc] px-2 py-0.5 font-display text-xs font-extrabold text-[#0c2a44]">
                        Picture round
                      </span>
                    ) : null}
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {question.options.map((option, optIdx) => (
                        <span
                          key={`${question.id}-${optIdx}`}
                          className="rounded-[0.7rem_0.9rem_0.65rem_0.95rem/0.85rem_0.65rem_0.95rem_0.75rem] border border-[#fff4dc]/20 bg-[#24143f]/75 px-2.5 py-1 font-sans text-xs font-bold text-[#fff4dc]/85"
                        >
                          {option}
                        </span>
                      ))}
                    </div>
                  </li>
                ))}
              </ol>
            </div>
            )}
          </>
        ) : null}
      </motion.div>
    </div>
  );
}
