"use client";

import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import NumberFlow from "@number-flow/react";
import {
  ArrowLeft,
  Compass,
  Copy,
  Eye,
  Globe,
  Heart,
  Lock,
  RefreshCw,
  Rocket,
  Upload,
  Users,
} from "lucide-react";
import {
  QuizCreateSchema,
  SOCKET_EVENTS,
  formatRoomCode,
  type PublicQuizDetail,
  type PublicQuizFilter,
  type PublicQuizListing,
  type PublicRoomListing,
  type QuizGenre,
  type QuizType,
  type RoomCreateAck,
  type RoomPhase,
} from "@quizblast/shared";
import {
  createQuiz,
  duplicateQuiz,
  getPublicQuiz,
  listPublicQuizzes,
  listPublicRooms,
  recordQuizView,
  setQuizLike,
} from "@/lib/api";
import { getOwnerKey, setHostToken } from "@/lib/owner";
import { emitWithAck, ensureSocketConnected, getSocketClient } from "@/lib/socket";
import { sound } from "@/lib/sound";
import {
  QUIZ_GENRE_OPTIONS,
  QUIZ_TYPE_OPTIONS,
  genreLabel,
  quizTypeLabel,
} from "@/lib/quizCatalog";
import { useReducedMotionPreference } from "@/lib/motion";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { UserMenu } from "@/components/auth/UserMenu";
import { LottieSlot } from "@/components/fx/LottieSlot";
import { PublicQuizPreview } from "./PublicQuizPreview";

const CARD_TONES = ["sun", "sky", "hot-pink", "tangerine"] as const;
type CardToneName = (typeof CARD_TONES)[number];

const CARD_TONE_STYLES: Record<CardToneName, { card: string; chip: string }> = {
  sun: {
    card: "border-[#a78bfa]/70 bg-[#171030]/95",
    chip: "border-[#a78bfa]/50 bg-[#a78bfa]/10 text-[#ede4ff]",
  },
  sky: {
    card: "border-[#60a5fa]/70 bg-[#101a33]/95",
    chip: "border-[#60a5fa]/50 bg-[#60a5fa]/10 text-[#e2efff]",
  },
  "hot-pink": {
    card: "border-[#ff6fae]/70 bg-[#26102a]/95",
    chip: "border-[#ff6fae]/50 bg-[#ff6fae]/10 text-[#ffe4f1]",
  },
  tangerine: {
    card: "border-[#fb7185]/70 bg-[#2a0f1e]/95",
    chip: "border-[#fb7185]/50 bg-[#fb7185]/10 text-[#ffe1e8]",
  },
};

const PHASE_LABELS: Record<RoomPhase, string> = {
  LOBBY: "Lobby open",
  COUNTDOWN: "Starting soon",
  QUESTION_ACTIVE: "Question live",
  QUESTION_RESULT: "Reveal time",
  LEADERBOARD: "Leaderboard",
  PODIUM: "Podium",
  ENDED: "Ended",
};

const POLL_MS = 5000;
const ALL = "all" as const;
type TypeFilter = QuizType | typeof ALL;
type GenreFilter = QuizGenre | typeof ALL;

function formatQuizDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Recently published";
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export function BrowseClient() {
  const router = useRouter();
  const reduced = useReducedMotionPreference();

  const [rooms, setRooms] = useState<PublicRoomListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [publicQuizzes, setPublicQuizzes] = useState<PublicQuizListing[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogRefreshing, setCatalogRefreshing] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [catalogMessage, setCatalogMessage] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState<TypeFilter>(ALL);
  const [genreFilter, setGenreFilter] = useState<GenreFilter>(ALL);
  const [hostingQuizId, setHostingQuizId] = useState<string | null>(null);
  const [copyingQuizId, setCopyingQuizId] = useState<string | null>(null);
  const [likingQuizId, setLikingQuizId] = useState<string | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [previewDetail, setPreviewDetail] = useState<PublicQuizDetail | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const viewRecordedRef = useRef<string | null>(null);
  const publicQuizzesRef = useRef<PublicQuizListing[]>([]);
  publicQuizzesRef.current = publicQuizzes;

  const loadRooms = useCallback(async (initial: boolean) => {
    if (initial) setLoading(true);
    setRefreshing(true);
    try {
      const items = await listPublicRooms();
      setRooms(items);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't load public rooms.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const loadPublicQuizzes = useCallback(async (filter: PublicQuizFilter, initial: boolean) => {
    if (initial) setCatalogLoading(true);
    setCatalogRefreshing(true);
    try {
      const items = await listPublicQuizzes(filter, getOwnerKey());
      setPublicQuizzes(items);
      setCatalogError(null);
    } catch (err) {
      setCatalogError(
        err instanceof Error ? err.message : "Couldn't load the public quiz catalog.",
      );
    } finally {
      setCatalogLoading(false);
      setCatalogRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadRooms(true);
    const interval = setInterval(() => {
      void loadRooms(false);
    }, POLL_MS);
    return () => clearInterval(interval);
  }, [loadRooms]);

  useEffect(() => {
    const filter: PublicQuizFilter = {
      ...(typeFilter !== ALL ? { quizType: typeFilter } : {}),
      ...(genreFilter !== ALL ? { genre: genreFilter } : {}),
    };
    void loadPublicQuizzes(filter, true);
  }, [typeFilter, genreFilter, loadPublicQuizzes]);

  useEffect(() => {
    if (!previewId) {
      setPreviewDetail(null);
      setPreviewError(null);
      setPreviewLoading(false);
      viewRecordedRef.current = null;
      return;
    }

    let active = true;
    setPreviewDetail(null);
    setPreviewError(null);
    setPreviewLoading(true);

    void getPublicQuiz(previewId, getOwnerKey())
      .then(async (detail) => {
        if (!active) return;
        setPreviewDetail(detail);
        if (viewRecordedRef.current !== previewId) {
          viewRecordedRef.current = previewId;
          try {
            const viewCount = await recordQuizView(previewId);
            if (!active) return;
            setPreviewDetail((prev) => (prev ? { ...prev, viewCount } : prev));
            setPublicQuizzes((prev) =>
              prev.map((quiz) => (quiz.id === previewId ? { ...quiz, viewCount } : quiz)),
            );
          } catch {
            // The preview is still useful if the view counter update fails.
          }
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        const listing = publicQuizzesRef.current.find((quiz) => quiz.id === previewId);
        if (listing) {
          // Degrade to the catalog card data instead of blocking Host/Copy.
          setPreviewDetail({ ...listing, questions: [] });
          setPreviewError(null);
        } else {
          setPreviewError(err instanceof Error ? err.message : "Couldn't load that quiz preview.");
        }
      })
      .finally(() => {
        if (active) setPreviewLoading(false);
      });

    return () => {
      active = false;
    };
  }, [previewId]);

  const closePreview = useCallback(() => {
    setPreviewId(null);
  }, []);

  const handleToggleLike = async (quizId: string, nextLiked: boolean) => {
    if (likingQuizId) return;
    const previousQuiz = publicQuizzes.find((quiz) => quiz.id === quizId);
    const previousDetail = previewDetail?.id === quizId ? previewDetail : null;
    if (!previousQuiz && !previousDetail) return;

    const currentCount = previousDetail?.likeCount ?? previousQuiz?.likeCount ?? 0;
    const optimisticCount = Math.max(0, currentCount + (nextLiked ? 1 : -1));

    setCatalogError(null);
    setLikingQuizId(quizId);
    setPublicQuizzes((prev) =>
      prev.map((quiz) =>
        quiz.id === quizId ? { ...quiz, liked: nextLiked, likeCount: optimisticCount } : quiz,
      ),
    );
    if (previousDetail) {
      setPreviewDetail({ ...previousDetail, liked: nextLiked, likeCount: optimisticCount });
    }

    try {
      const result = await setQuizLike(quizId, getOwnerKey(), nextLiked);
      setPublicQuizzes((prev) =>
        prev.map((quiz) =>
          quiz.id === quizId ? { ...quiz, liked: result.liked, likeCount: result.likeCount } : quiz,
        ),
      );
      setPreviewDetail((prev) =>
        prev && prev.id === quizId
          ? { ...prev, liked: result.liked, likeCount: result.likeCount }
          : prev,
      );
      sound.play("join-pop", 0.35);
    } catch (err) {
      if (previousQuiz) {
        setPublicQuizzes((prev) => prev.map((quiz) => (quiz.id === quizId ? previousQuiz : quiz)));
      }
      if (previousDetail) {
        setPreviewDetail(previousDetail);
      }
      setCatalogError(err instanceof Error ? err.message : "Couldn't update that like.");
    } finally {
      setLikingQuizId(null);
    }
  };

  const refreshAll = () => {
    const filter: PublicQuizFilter = {
      ...(typeFilter !== ALL ? { quizType: typeFilter } : {}),
      ...(genreFilter !== ALL ? { genre: genreFilter } : {}),
    };
    void loadRooms(false);
    void loadPublicQuizzes(filter, false);
  };

  const handleHostQuiz = async (quiz: PublicQuizListing) => {
    if (hostingQuizId) return;
    setCatalogError(null);
    setCatalogMessage(null);
    setHostingQuizId(quiz.id);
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
      setCatalogError(err instanceof Error ? err.message : "Couldn't open a room for that quiz.");
    } finally {
      setHostingQuizId(null);
    }
  };

  const handleCopyQuiz = async (quiz: PublicQuizListing) => {
    if (copyingQuizId) return;
    setCatalogError(null);
    setCatalogMessage(null);
    setCopyingQuizId(quiz.id);
    try {
      const copy = await duplicateQuiz(quiz.id, getOwnerKey());
      sound.play("join-pop", 0.45);
      router.push(`/host/new?edit=${encodeURIComponent(copy.id)}`);
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : "Couldn't copy that quiz.");
    } finally {
      setCopyingQuizId(null);
    }
  };

  const handleUploadFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setCatalogError(null);
    setCatalogMessage(null);

    if (file.size > 1024 * 1024) {
      setCatalogError("That JSON file is too large. Keep it under 1 MB.");
      return;
    }

    let raw: unknown;
    try {
      raw = JSON.parse(await file.text());
    } catch {
      setCatalogError("That file isn't valid JSON.");
      return;
    }

    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      setCatalogError("Upload a JSON object with a title and questions.");
      return;
    }

    const parsed = QuizCreateSchema.safeParse({
      ...(raw as Record<string, unknown>),
      ownerKey: getOwnerKey(),
      isPublic: true,
    });
    if (!parsed.success) {
      setCatalogError(
        parsed.error.issues[0]?.message ?? "That quiz file is missing required fields.",
      );
      return;
    }

    setUploading(true);
    try {
      const created = await createQuiz(parsed.data);
      setTypeFilter(ALL);
      setGenreFilter(ALL);
      await loadPublicQuizzes({}, false);
      setCatalogMessage(`Published "${created.title}" to the public catalog.`);
      sound.play("join-pop", 0.55);
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : "Couldn't upload that quiz.");
    } finally {
      setUploading(false);
    }
  };

  const busyRefreshing = refreshing || catalogRefreshing;

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-[#b9a3f0]/10 bg-[#070511]/75 px-4 py-4 text-[#ece4fb] backdrop-blur-xl md:px-8">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3 md:gap-4">
            <Link
              href="/"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#b9a3f0]/10 bg-[#ece4fb]/[0.045] px-3.5 py-2 font-display text-sm font-extrabold transition-colors hover:border-[#b9a3f0]/20 hover:bg-[#ece4fb]/[0.08]"
              style={{ boxShadow: "var(--shadow-xs)" }}
            >
              <ArrowLeft className="h-4 w-4" strokeWidth={2.75} />
              Home
            </Link>
            <h1
              className="flex items-center gap-2 font-display text-3xl font-extrabold tracking-tight md:text-4xl"
              style={{ textShadow: "3px 4px 0 rgba(10, 4, 22, 0.45)" }}
            >
              <span className="flex h-10 w-10 -rotate-3 items-center justify-center rounded-[0.8rem_1.05rem_0.75rem_1.1rem/1rem_0.75rem_1.1rem_0.85rem] border-2 border-[#8b5cf6]/60 bg-[#101a33]/90 text-[#dbeafe] shadow-[0_2px_0_rgba(3,2,8,0.5)]">
                <Compass className="h-6 w-6" strokeWidth={2.9} />
              </span>
              Public Rooms
            </h1>
            <Badge tone="hot-pink" tilt={-2}>
              Rooms + Quiz Catalog
            </Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <UserMenu />
            <button
              type="button"
              onClick={refreshAll}
              disabled={busyRefreshing}
              aria-label={busyRefreshing ? "Refreshing" : "Refresh public rooms and quiz catalog"}
              title="Refresh"
              className="inline-flex h-11 w-12 shrink-0 cursor-pointer items-center justify-center rounded-[0.9rem_1.15rem_0.85rem_1.2rem/1.1rem_0.85rem_1.2rem_0.95rem] border-2 border-[#b9a3f0]/60 bg-[#1a1238]/80 text-[#ece4fb] transition-colors hover:border-[#b9a3f0] hover:bg-[#241a4e] disabled:cursor-default disabled:opacity-70"
            >
              <RefreshCw
                className={`h-4 w-4 ${busyRefreshing && !reduced ? "animate-spin" : ""}`}
                strokeWidth={2.75}
              />
            </button>
            <Button
              variant="sky"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
            >
              <Upload className="h-4 w-4" strokeWidth={2.75} />
              {uploading ? "Uploading…" : "Upload Public Quiz"}
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="sr-only"
              aria-label="Upload public quiz JSON file"
              onChange={(event) => void handleUploadFile(event)}
            />
            <Link href="/host/new">
              <Button variant="primary" size="sm">
                <Rocket className="h-4 w-4" strokeWidth={2.75} />
                Build a Quiz
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 md:px-8">
        <section aria-labelledby="public-catalog-heading" className="mb-12">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2
                id="public-catalog-heading"
                className="font-display text-3xl font-extrabold tracking-tight text-[#ece4fb] md:text-4xl"
              >
                Public Quiz Catalog
              </h2>
              <p className="mt-2 max-w-2xl font-sans text-sm font-bold text-[#ece4fb]/80 md:text-base">
                Filter public quizzes by type and genre, host one instantly, or copy it into your
                crate to edit. You can also upload a QuizMeUp JSON file to publish directly.
              </p>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-end gap-3">
            <label className="block">
              <span className="mb-1.5 block font-display text-sm font-extrabold text-[#ece4fb]/85">
                Quiz type
              </span>
              <select
                aria-label="Filter by quiz type"
                value={typeFilter}
                onChange={(event) => setTypeFilter(event.target.value as TypeFilter)}
                className="min-h-11 rounded-[0.9rem_1.2rem_0.85rem_1.25rem/1.15rem_0.85rem_1.25rem_0.95rem] border-2 border-[#b9a3f0]/45 bg-[#1a1238] px-3.5 py-2 font-sans text-sm font-bold text-[#ece4fb] focus:border-[#a78bfa] focus:outline-none"
              >
                <option value={ALL}>All types</option>
                {QUIZ_TYPE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block font-display text-sm font-extrabold text-[#ece4fb]/85">
                Genre
              </span>
              <select
                aria-label="Filter by genre"
                value={genreFilter}
                onChange={(event) => setGenreFilter(event.target.value as GenreFilter)}
                className="min-h-11 rounded-[0.9rem_1.2rem_0.85rem_1.25rem/1.15rem_0.85rem_1.25rem_0.95rem] border-2 border-[#b9a3f0]/45 bg-[#1a1238] px-3.5 py-2 font-sans text-sm font-bold text-[#ece4fb] focus:border-[#a78bfa] focus:outline-none"
              >
                <option value={ALL}>All genres</option>
                {QUIZ_GENRE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            {(typeFilter !== ALL || genreFilter !== ALL) && (
              <Button
                variant="paper"
                size="sm"
                onClick={() => {
                  setTypeFilter(ALL);
                  setGenreFilter(ALL);
                }}
              >
                Clear Filters
              </Button>
            )}
          </div>

          <AnimatePresence>
            {catalogError ? (
              <motion.div
                role="alert"
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-[1.1rem_1.4rem_1.05rem_1.45rem/1.35rem_1.05rem_1.45rem_1.15rem] border-[2.5px] border-[#8b5cf6]/60 bg-[#26102a]/90 p-4 font-display font-extrabold text-[#ffe1e8] shadow-[0_2px_0_rgba(3,2,8,0.5)]"
              >
                <span>{catalogError}</span>
                <Button variant="paper" size="sm" onClick={refreshAll}>
                  Try Again
                </Button>
              </motion.div>
            ) : null}
          </AnimatePresence>

          <AnimatePresence>
            {catalogMessage ? (
              <motion.div
                role="status"
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="mt-5 flex items-center justify-between gap-3 rounded-[1.1rem_1.4rem_1.05rem_1.45rem/1.35rem_1.05rem_1.45rem_1.15rem] border-[2.5px] border-[#8b5cf6]/60 bg-[#1b1238]/90 p-4 font-display font-extrabold text-[#dbeafe] shadow-[0_2px_0_rgba(3,2,8,0.5)]"
              >
                <span>{catalogMessage}</span>
                <button
                  type="button"
                  onClick={() => setCatalogMessage(null)}
                  aria-label="Dismiss message"
                  className="cursor-pointer text-lg font-extrabold"
                >
                  ×
                </button>
              </motion.div>
            ) : null}
          </AnimatePresence>

          <div className="mt-6">
            {catalogLoading ? (
              <div className="flex min-h-48 flex-col items-center justify-center gap-3 p-8">
                <LottieSlot name="loading-dots" size={64} />
                <p className="font-display text-2xl font-extrabold text-[#ece4fb]">
                  Opening the public catalog…
                </p>
              </div>
            ) : publicQuizzes.length === 0 ? (
              <div className="paper-card relative mx-auto max-w-2xl rotate-[-0.4deg] p-6 text-center md:p-8">
                <span
                  aria-hidden="true"
                  className="tape -top-3 left-1/2 -ml-9 !w-18 !bg-[#1b1238]/90"
                />
                <Badge tone="sun" tilt={-2}>
                  Catalog empty
                </Badge>
                <h3 className="mt-3 font-display text-3xl font-extrabold text-[#e6dcfb] md:text-4xl">
                  No public quizzes match yet.
                </h3>
                <p className="mx-auto mt-2 max-w-md font-sans text-base font-bold text-[#e6dcfb]/80">
                  Publish one from the Quiz Builder, toggle a quiz public in your crate, or upload a
                  JSON quiz file to put it here.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-3">
                  <Button
                    variant="sky"
                    size="md"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                  >
                    <Upload className="h-5 w-5" strokeWidth={2.75} />
                    Upload Public Quiz
                  </Button>
                  <Link href="/host/new">
                    <Button variant="sun" size="md">
                      <Rocket className="h-5 w-5" strokeWidth={2.75} />
                      Build a Quiz
                    </Button>
                  </Link>
                </div>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                <AnimatePresence initial={false}>
                  {publicQuizzes.map((quiz, idx) => {
                    const tone = CARD_TONES[idx % CARD_TONES.length] ?? "sun";
                    const styles = CARD_TONE_STYLES[tone];
                    const isHosting = hostingQuizId === quiz.id;
                    const isCopying = copyingQuizId === quiz.id;
                    const isLiking = likingQuizId === quiz.id;
                    return (
                      <motion.div
                        key={quiz.id}
                        initial={reduced ? { opacity: 0 } : { opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -8 }}
                        transition={{ duration: reduced ? 0.01 : 0.2, ease: "easeOut" }}
                      >
                        <article
                          className={`flex h-full flex-col rounded-2xl border-2 p-4 shadow-[0_2px_0_rgba(3,2,8,0.5)] ${styles.card}`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold tracking-wide uppercase ${styles.chip}`}
                              >
                                {quizTypeLabel(quiz.quizType)}
                              </span>
                              <span className="inline-flex items-center rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] font-semibold text-[#ece4fb]/70">
                                {genreLabel(quiz.genre)}
                              </span>
                            </div>
                            <span className="shrink-0 pt-0.5 text-[10px] font-medium text-[#ece4fb]/45">
                              {formatQuizDate(quiz.createdAt)}
                            </span>
                          </div>

                          <h3 className="mt-2.5 line-clamp-2 font-display text-base leading-snug font-extrabold break-words text-[#ece4fb]">
                            {quiz.title}
                          </h3>
                          <p className="mt-1.5 line-clamp-2 font-sans text-xs leading-relaxed font-medium text-[#ece4fb]/60">
                            {quiz.previewQuestion || "No questions yet."}
                          </p>

                          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-[#ece4fb]/65">
                            <span className="inline-flex items-center gap-1">
                              <Globe className="h-3.5 w-3.5" strokeWidth={2.4} />
                              {quiz.questionCount}{" "}
                              {quiz.questionCount === 1 ? "question" : "questions"}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Eye className="h-3.5 w-3.5" strokeWidth={2.4} />
                              {quiz.viewCount} {quiz.viewCount === 1 ? "view" : "views"}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Heart
                                className="h-3.5 w-3.5"
                                strokeWidth={2.4}
                                fill={quiz.liked ? "currentColor" : "none"}
                              />
                              {quiz.likeCount} {quiz.likeCount === 1 ? "like" : "likes"}
                            </span>
                          </div>

                          <div className="mt-auto border-t border-white/10 pt-3">
                            <div className="mt-3 flex items-center gap-1.5">
                              <Button
                                variant="primary"
                                size="sm"
                                onClick={() => void handleHostQuiz(quiz)}
                                disabled={Boolean(hostingQuizId) || isCopying}
                                className="min-h-9 flex-1 px-3 text-xs"
                                style={{ borderRadius: "0.7rem" }}
                              >
                                <Rocket className="h-4 w-4" strokeWidth={2.6} />
                                {isHosting ? "Opening…" : "Host Quiz"}
                              </Button>
                              <Button
                                variant={quiz.liked ? "primary" : "paper"}
                                size="sm"
                                onClick={() => void handleToggleLike(quiz.id, !quiz.liked)}
                                disabled={isLiking}
                                aria-pressed={quiz.liked}
                                aria-label={
                                  quiz.liked ? `Unlike ${quiz.title}` : `Like ${quiz.title}`
                                }
                                className="min-h-9 px-3 text-xs"
                                style={{ borderRadius: "0.7rem" }}
                              >
                                <Heart
                                  className="h-3.5 w-3.5"
                                  strokeWidth={2.5}
                                  fill={quiz.liked ? "currentColor" : "none"}
                                />
                                {isLiking ? "…" : quiz.likeCount}
                              </Button>
                            </div>
                            <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                              <Button
                                variant="paper"
                                size="sm"
                                onClick={() => setPreviewId(quiz.id)}
                                className="min-h-9 px-3 text-xs"
                                style={{ borderRadius: "0.7rem" }}
                              >
                                <Eye className="h-3.5 w-3.5" strokeWidth={2.5} />
                                Preview
                              </Button>
                              <Button
                                variant="paper"
                                size="sm"
                                onClick={() => void handleCopyQuiz(quiz)}
                                disabled={Boolean(copyingQuizId) || isHosting}
                                aria-label={`Copy and edit ${quiz.title}`}
                                className="min-h-9 px-3 text-xs"
                                style={{ borderRadius: "0.7rem" }}
                              >
                                <Copy className="h-3.5 w-3.5" strokeWidth={2.5} />
                                {isCopying ? "Copying…" : "Copy & Edit"}
                              </Button>
                            </div>
                          </div>
                        </article>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              </div>
            )}
          </div>
          <p className="mt-5 text-center font-display text-sm font-bold text-[#ece4fb]/75">
            {publicQuizzes.length} {publicQuizzes.length === 1 ? "public quiz" : "public quizzes"}{" "}
            in this view
          </p>
        </section>

        <section aria-labelledby="live-rooms-heading">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2
                id="live-rooms-heading"
                className="font-display text-3xl font-extrabold tracking-tight text-[#ece4fb] md:text-4xl"
              >
                Live Public Rooms
              </h2>
              <p className="mt-1.5 font-sans text-sm font-bold text-[#ece4fb]/75 md:text-base">
                Join a room that is open right now, or watch as a spectator.
              </p>
            </div>
          </div>

          <AnimatePresence>
            {error ? (
              <motion.div
                role="alert"
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-[1.1rem_1.4rem_1.05rem_1.45rem/1.35rem_1.05rem_1.45rem_1.15rem] border-[2.5px] border-[#8b5cf6]/60 bg-[#26102a]/90 p-4 font-display font-extrabold text-[#ffe1e8] shadow-[0_2px_0_rgba(3,2,8,0.5)]"
              >
                <span>{error}</span>
                <Button variant="paper" size="sm" onClick={() => void loadRooms(true)}>
                  Try Again
                </Button>
              </motion.div>
            ) : null}
          </AnimatePresence>

          {loading ? (
            <div className="flex min-h-64 flex-col items-center justify-center gap-4 p-8">
              <LottieSlot name="loading-dots" size={72} />
              <p className="font-display text-2xl font-extrabold">Scouting the public rooms…</p>
            </div>
          ) : rooms.length === 0 ? (
            <div className="paper-card relative mx-auto max-w-2xl rotate-[-0.6deg] p-6 text-center md:p-10">
              <span
                aria-hidden="true"
                className="tape -top-3 left-1/2 -ml-9 !w-18 !bg-[#101a33]/90"
              />
              <Badge tone="sky" tilt={-2}>
                Quiet in here…
              </Badge>
              <div className="mt-4 flex justify-center">
                <LottieSlot name="waiting-lobby" size={96} />
              </div>
              <h2 className="mt-3 font-display text-3xl font-extrabold text-[#e6dcfb] md:text-4xl">
                No public parties right now.
              </h2>
              <p className="mx-auto mt-2 max-w-md font-sans text-base font-bold text-[#e6dcfb]/80">
                Every public room shows up here automatically with live player counts. Host a quiz
                and flip your room to public in the lobby to claim the first spot.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <Link href="/host/new">
                  <Button variant="sun" size="lg">
                    <Rocket className="h-5 w-5" strokeWidth={2.75} />
                    Build a Quiz
                  </Button>
                </Link>
                <Link href="/host/library">
                  <Button variant="paper" size="lg">
                    Open the Crate
                  </Button>
                </Link>
              </div>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <AnimatePresence initial={false}>
                {rooms.map((room, idx) => {
                  const tone = CARD_TONES[idx % CARD_TONES.length] ?? "sun";
                  const styles = CARD_TONE_STYLES[tone];
                  const joinable = !room.locked && room.phase !== "ENDED";
                  return (
                    <motion.div
                      key={room.code}
                      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: reduced ? 0.01 : 0.2, ease: "easeOut" }}
                    >
                      <article
                        className={`flex h-full flex-col rounded-2xl border-2 p-4 shadow-[0_2px_0_rgba(3,2,8,0.5)] ${styles.card}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold tracking-wide uppercase ${styles.chip}`}
                          >
                            {PHASE_LABELS[room.phase]}
                          </span>
                          <span className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-xs font-bold tracking-wider text-[#ece4fb]/85">
                            {formatRoomCode(room.code)}
                          </span>
                        </div>

                        <h2 className="mt-2.5 line-clamp-2 font-display text-base leading-snug font-extrabold break-words text-[#ece4fb]">
                          {room.quizTitle}
                        </h2>

                        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px] font-semibold">
                          {room.hasPassword ? (
                            <span className="inline-flex items-center gap-1 rounded-md border border-[#a78bfa]/35 bg-white/[0.04] px-2 py-0.5 text-[#ece4fb]/75">
                              <Lock className="h-3 w-3" strokeWidth={2.5} />
                              Password
                            </span>
                          ) : (
                            <span className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[#ece4fb]/70">
                              Open Door
                            </span>
                          )}
                          {room.locked ? (
                            <span className="inline-flex items-center gap-1 rounded-md border border-[#fb7185]/35 bg-[#fb7185]/10 px-2 py-0.5 text-[#ffe1e8]">
                              <Lock className="h-3 w-3" strokeWidth={2.5} />
                              Locked
                            </span>
                          ) : null}
                        </div>

                        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-[#ece4fb]/65">
                          <span className="inline-flex items-center gap-1">
                            <Users className="h-3.5 w-3.5" strokeWidth={2.4} />
                            <NumberFlow value={room.playerCount} /> players
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Eye className="h-3.5 w-3.5" strokeWidth={2.4} />
                            <NumberFlow value={room.spectatorCount} /> watching
                          </span>
                        </div>

                        <div className="mt-auto border-t border-white/10 pt-3">
                          <div className="mt-3">
                            {joinable ? (
                              <Link href={`/join/${room.code}`} className="block">
                                <Button
                                  variant="primary"
                                  size="sm"
                                  className="min-h-9 w-full px-3 text-xs"
                                  style={{ borderRadius: "0.7rem" }}
                                >
                                  <Rocket className="h-4 w-4" strokeWidth={2.6} />
                                  Join or Watch
                                </Button>
                              </Link>
                            ) : (
                              <Button
                                variant="paper"
                                size="sm"
                                disabled
                                className="min-h-9 w-full px-3 text-xs"
                                style={{ borderRadius: "0.7rem" }}
                              >
                                Locked - can&apos;t join yet
                              </Button>
                            )}
                          </div>
                        </div>
                      </article>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          )}

          <p className="mt-8 text-center font-display text-sm font-bold text-[#ece4fb]/80">
            Auto-refreshes every 5 seconds · {rooms.length}{" "}
            {rooms.length === 1 ? "public room" : "public rooms"} live
          </p>
        </section>
      </main>

      {previewId ? (
        <PublicQuizPreview
          detail={previewDetail}
          loading={previewLoading}
          error={previewError}
          liking={likingQuizId === previewId}
          hosting={hostingQuizId === previewId}
          copying={copyingQuizId === previewId}
          onClose={closePreview}
          onToggleLike={() => {
            if (previewDetail) void handleToggleLike(previewDetail.id, !previewDetail.liked);
          }}
          onHost={() => {
            if (previewDetail) void handleHostQuiz(previewDetail);
          }}
          onCopy={() => {
            if (previewDetail) void handleCopyQuiz(previewDetail);
          }}
        />
      ) : null}
    </div>
  );
}
