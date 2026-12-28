"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  Copy,
  Edit3,
  Globe,
  History as HistoryIcon,
  Plus,
  Rocket,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { SOCKET_EVENTS, type Quiz, type RoomCreateAck } from "@quizblast/shared";
import { deleteQuiz, duplicateQuiz, listQuizzes, updateQuiz } from "@/lib/api";
import { getOwnerKey, setHostToken } from "@/lib/owner";
import { genreLabel, quizTypeLabel } from "@/lib/quizCatalog";
import { emitWithAck, ensureSocketConnected, getSocketClient } from "@/lib/socket";
import { sound } from "@/lib/sound";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { UserMenu } from "@/components/auth/UserMenu";
import { LottieSlot } from "@/components/fx/LottieSlot";
import { EmptyQuizzesState } from "./EmptyQuizzesState";

const CARD_TONES = ["sun", "sky", "lime", "tangerine"] as const;

function formatCreated(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Recently built";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export function QuizLibrary() {
  const router = useRouter();
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [hostingId, setHostingId] = useState<string | null>(null);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadQuizzes = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const ownerKey = getOwnerKey();
      const items = await listQuizzes(ownerKey);
      setQuizzes(items);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Couldn't load your crate.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadQuizzes();
  }, [loadQuizzes]);

  const handleHost = async (quiz: Quiz) => {
    if (hostingId) return;
    setError(null);
    setSuccess(null);
    setHostingId(quiz.id);
    try {
      const socket = getSocketClient();
      await ensureSocketConnected(socket);
      const ack = await emitWithAck<RoomCreateAck>(socket, SOCKET_EVENTS.ROOM_CREATE, {
        quizId: quiz.id,
        ownerKey: getOwnerKey(),
        settings: { autoAdvance: false, showLeaderboardEachRound: true, shuffleOptions: true },
      });
      if (!ack.ok) {
        throw new Error(ack.error.message);
      }
      setHostToken(ack.code, ack.hostToken);
      sound.play("join-pop");
      router.push(`/host/${ack.code}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't open a room for that quiz.");
    } finally {
      setHostingId(null);
    }
  };

  const handleDuplicate = async (quiz: Quiz) => {
    if (duplicatingId) return;
    setError(null);
    setSuccess(null);
    setDuplicatingId(quiz.id);
    try {
      const copy = await duplicateQuiz(quiz.id, getOwnerKey());
      setQuizzes((prev) => [copy, ...prev]);
      setSuccess(`Cloned "${copy.title}" and dropped it at the top.`);
      sound.play("join-pop", 0.45);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't duplicate that quiz.");
    } finally {
      setDuplicatingId(null);
    }
  };

  const handleTogglePublic = async (quiz: Quiz) => {
    if (publishingId) return;
    setError(null);
    setSuccess(null);
    setPublishingId(quiz.id);
    try {
      const updated = await updateQuiz(quiz.id, getOwnerKey(), { isPublic: !quiz.isPublic });
      setQuizzes((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setSuccess(
        updated.isPublic
          ? `"${updated.title}" is now live in the public catalog.`
          : `"${updated.title}" is private again.`,
      );
      sound.play("join-pop", 0.45);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't update public visibility.");
    } finally {
      setPublishingId(null);
    }
  };

  const handleDelete = async (quiz: Quiz) => {
    if (deletingId) return;
    setError(null);
    setSuccess(null);
    setDeletingId(quiz.id);
    try {
      await deleteQuiz(quiz.id, getOwnerKey());
      setQuizzes((prev) => prev.filter((q) => q.id !== quiz.id));
      setConfirmDeleteId(null);
      setSuccess(`Poof - "${quiz.title}" is gone.`);
      sound.play("wrong", 0.35);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't delete that quiz.");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-[#b9a3f0]/10 bg-[#070511]/75 px-4 py-4 text-[#ece4fb] backdrop-blur-xl md:px-8">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3 md:gap-4">
            <Link
              href="/"
              className="inline-flex min-h-11 items-center gap-2 rounded-[0.9rem_1.2rem_0.85rem_1.25rem/1.15rem_0.85rem_1.25rem_0.95rem] border-2 border-[#b9a3f0]/60 bg-[#1a1238]/75 px-3.5 py-2 font-display text-sm font-extrabold text-[#ece4fb] transition-colors hover:border-[#b9a3f0] hover:bg-[#241a4e]"
              style={{ boxShadow: "var(--shadow-xs)" }}
            >
              <ArrowLeft className="h-4 w-4" strokeWidth={2.75} />
              Home
            </Link>
            <h1 className="font-display text-3xl tracking-tight md:text-4xl">Quiz Crate</h1>
            <Badge tone="hot-pink" tilt={-2}>
              Host Menu
            </Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <UserMenu />
            <Link href="/history">
              <Button variant="paper" size="md">
                <HistoryIcon className="h-5 w-5" strokeWidth={2.75} />
                History
              </Button>
            </Link>
            <Link href="/host/new">
              <Button variant="primary" size="md">
                <Plus className="h-5 w-5" strokeWidth={3} />
                Build New Quiz
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 md:px-8 md:py-10">
        <AnimatePresence>
          {error ? (
            <motion.div
              key="lib-error"
              role="alert"
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="mb-6 flex items-start justify-between gap-3 rounded-[1.1rem_1.4rem_1.05rem_1.45rem/1.35rem_1.05rem_1.45rem_1.15rem] border-[2.5px] border-[#8b5cf6]/60 bg-[#26102a]/90 p-4 font-display font-extrabold text-[#ffe1e8] shadow-[0_2px_0_rgba(3,2,8,0.5)]"
            >
              <span>{error}</span>
              <button
                type="button"
                onClick={() => setError(null)}
                aria-label="Dismiss error"
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border-2 border-[#8b5cf6]/60"
              >
                <X className="h-4 w-4" strokeWidth={3} />
              </button>
            </motion.div>
          ) : null}
        </AnimatePresence>

        <AnimatePresence>
          {success ? (
            <motion.div
              key="lib-success"
              role="status"
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="mb-6 flex items-center justify-between gap-3 rounded-[1.1rem_1.4rem_1.05rem_1.45rem/1.35rem_1.05rem_1.45rem_1.15rem] border-[2.5px] border-[#8b5cf6]/60 bg-[#1b1238]/90 p-4 font-display font-extrabold text-[#dbeafe] shadow-[0_2px_0_rgba(3,2,8,0.5)]"
            >
              <span>{success}</span>
              <button
                type="button"
                onClick={() => setSuccess(null)}
                aria-label="Dismiss message"
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border-2 border-[#8b5cf6]/60"
              >
                <X className="h-4 w-4" strokeWidth={3} />
              </button>
            </motion.div>
          ) : null}
        </AnimatePresence>

        {loading ? (
          <div className="flex min-h-64 flex-col items-center justify-center gap-4 p-8">
            <LottieSlot name="loading-dots" size={72} />
            <p className="font-display text-2xl font-extrabold">Rummaging through the crate…</p>
          </div>
        ) : loadError ? (
          <div className="paper-card mx-auto max-w-xl rotate-[-0.8deg] p-6 text-center">
            <h2 className="font-display text-3xl font-extrabold text-[#e6dcfb]">
              Couldn&apos;t crack the crate open.
            </h2>
            <p className="mt-2 font-sans font-bold text-[#e6dcfb]/80">{loadError}</p>
            <div className="mt-5 flex justify-center gap-3">
              <Button variant="sun" size="md" onClick={() => void loadQuizzes()}>
                Try Again
              </Button>
            </div>
          </div>
        ) : quizzes.length === 0 ? (
          <EmptyQuizzesState />
        ) : (
          <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            <AnimatePresence initial={false}>
              {quizzes.map((quiz, idx) => {
                const tone = CARD_TONES[idx % CARD_TONES.length] ?? "sun";
                const isHosting = hostingId === quiz.id;
                const isDuplicating = duplicatingId === quiz.id;
                const isPublishing = publishingId === quiz.id;
                const isDeleting = deletingId === quiz.id;
                const confirming = confirmDeleteId === quiz.id;
                const firstQuestion = quiz.questions[0]?.text;

                return (
                  <motion.div
                    key={quiz.id}
                    layout
                    initial={{ opacity: 0, scale: 0.9, y: 18 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.88, y: -12 }}
                    transition={{
                      type: "spring",
                      stiffness: 400,
                      damping: 24,
                      delay: Math.min(idx * 0.05, 0.3),
                    }}
                  >
                    <Card
                      tone={tone}
                      tilt={idx % 2 === 0 ? -1 : 1}
                      className="flex h-full flex-col p-4 md:p-5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <Badge tone="paper" tilt={-2}>
                          {quiz.questions.length}{" "}
                          {quiz.questions.length === 1 ? "question" : "questions"}
                        </Badge>
                        <span className="font-display text-sm font-bold text-[#ece4fb]/85">
                          {formatCreated(quiz.createdAt)}
                        </span>
                      </div>

                      <h2 className="mt-3 font-display text-2xl leading-tight break-words md:text-3xl">
                        {quiz.title}
                      </h2>
                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-[0.8rem_1.05rem_0.75rem_1.1rem/1rem_0.75rem_1.1rem_0.85rem] border-2 border-[#8b5cf6]/60 bg-[#101a33]/90 px-2.5 py-1 font-display text-xs font-extrabold text-[#dbeafe] shadow-[0_2px_0_rgba(3,2,8,0.5)]">
                          {quizTypeLabel(quiz.quizType)}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-[0.8rem_1.05rem_0.75rem_1.1rem/1rem_0.75rem_1.1rem_0.85rem] border-2 border-[#8b5cf6]/60 bg-[#1b1238]/90 px-2.5 py-1 font-display text-xs font-extrabold text-[#e6dcfb] shadow-[0_2px_0_rgba(3,2,8,0.5)]">
                          <Tag className="h-3.5 w-3.5" strokeWidth={2.9} />
                          {genreLabel(quiz.genre)}
                        </span>
                        <span
                          className={
                            quiz.isPublic
                              ? "inline-flex items-center gap-1 rounded-[0.8rem_1.05rem_0.75rem_1.1rem/1rem_0.75rem_1.1rem_0.85rem] border-2 border-[#8b5cf6]/60 bg-[#1b1238]/90 px-2.5 py-1 font-display text-xs font-extrabold text-[#dbeafe] shadow-[0_2px_0_rgba(3,2,8,0.5)]"
                              : "inline-flex items-center gap-1 rounded-[0.8rem_1.05rem_0.75rem_1.1rem/1rem_0.75rem_1.1rem_0.85rem] border-2 border-[#b9a3f0]/45 bg-[#1a1238]/75 px-2.5 py-1 font-display text-xs font-extrabold text-[#ece4fb]/80"
                          }
                        >
                          <Globe className="h-3.5 w-3.5" strokeWidth={2.9} />
                          {quiz.isPublic ? "Public" : "Private"}
                        </span>
                      </div>
                      {firstQuestion ? (
                        <p className="mt-2 line-clamp-2 font-sans text-sm font-bold text-[#ece4fb]/85">
                          First up: {firstQuestion}
                        </p>
                      ) : (
                        <p className="mt-2 font-sans text-sm font-bold text-[#ece4fb]/85">
                          Add a question to get this party rolling.
                        </p>
                      )}

                      <div className="mt-auto pt-5">
                        {confirming ? (
                          <div className="space-y-2">
                            <p className="font-display text-base font-extrabold">
                              Nuke this quiz for good?
                            </p>
                            <div className="flex flex-wrap gap-2">
                              <Button
                                variant="danger"
                                size="sm"
                                onClick={() => void handleDelete(quiz)}
                                disabled={isDeleting}
                              >
                                <Trash2 className="h-4 w-4" strokeWidth={2.75} />
                                {isDeleting ? "Deleting…" : "Yes, Delete It"}
                              </Button>
                              <Button
                                variant="paper"
                                size="sm"
                                onClick={() => setConfirmDeleteId(null)}
                                disabled={isDeleting}
                              >
                                Keep It
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-2.5">
                            <Button
                              variant="primary"
                              size="md"
                              onClick={() => void handleHost(quiz)}
                              disabled={Boolean(hostingId)}
                              className="w-full"
                            >
                              <Rocket className="h-5 w-5" strokeWidth={2.75} />
                              {isHosting ? "Opening Room…" : "Host This"}
                            </Button>

                            <div className="flex flex-wrap items-center gap-2">
                              <Link
                                href={`/host/new?edit=${encodeURIComponent(quiz.id)}`}
                                className="flex-1"
                              >
                                <Button variant="paper" size="sm" className="w-full">
                                  <Edit3 className="h-4 w-4" strokeWidth={2.75} />
                                  Edit
                                </Button>
                              </Link>
                              <Button
                                variant={quiz.isPublic ? "paper" : "sun"}
                                size="sm"
                                onClick={() => void handleTogglePublic(quiz)}
                                disabled={isPublishing}
                                aria-label={
                                  quiz.isPublic
                                    ? `Make ${quiz.title} private`
                                    : `Publish ${quiz.title} to public catalog`
                                }
                              >
                                <Globe className="h-4 w-4" strokeWidth={2.75} />
                                {isPublishing
                                  ? "Updating…"
                                  : quiz.isPublic
                                    ? "Make Private"
                                    : "Publish"}
                              </Button>
                              <Button
                                variant="paper"
                                size="sm"
                                onClick={() => void handleDuplicate(quiz)}
                                disabled={isDuplicating}
                              >
                                <Copy className="h-4 w-4" strokeWidth={2.75} />
                                {isDuplicating ? "Cloning…" : "Copy"}
                              </Button>
                              <Button
                                variant="paper"
                                size="sm"
                                onClick={() => setConfirmDeleteId(quiz.id)}
                                aria-label={`Delete ${quiz.title}`}
                              >
                                <Trash2 className="h-4 w-4" strokeWidth={2.75} />
                                Delete
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>
                    </Card>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        )}
      </main>
    </div>
  );
}
