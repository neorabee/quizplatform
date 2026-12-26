"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, Plus, Rocket, Save, X } from "lucide-react";
import {
  QuizCreateSchema,
  QuizGenreSchema,
  QuizTypeSchema,
  SOCKET_EVENTS,
  type Quiz,
  type QuizCreateInput,
  type QuizGenre,
  type QuizType,
  type RoomCreateAck,
} from "@quizblast/shared";
import {
  adminGetPublicQuiz,
  adminUpdatePublicQuiz,
  createQuiz,
  getQuiz,
  updateQuiz,
} from "@/lib/api";
import { QUIZ_GENRE_OPTIONS, QUIZ_TYPE_OPTIONS } from "@/lib/quizCatalog";
import {
  clearDraft,
  draftStorageKey,
  getOwnerKey,
  readDraft,
  setHostToken,
  writeDraft,
} from "@/lib/owner";
import { emitWithAck, ensureSocketConnected, getSocketClient } from "@/lib/socket";
import { sound } from "@/lib/sound";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { UserMenu } from "@/components/auth/UserMenu";
import { LottieSlot } from "@/components/fx/LottieSlot";
import {
  QuestionEditorCard,
  type DraftQuestion,
  type DraftQuestionType,
} from "./QuestionEditorCard";
import { QuizPreviewCard } from "./QuizPreviewCard";

interface StoredDraft {
  title: string;
  questions: DraftQuestion[];
  quizType: QuizType;
  genre: QuizGenre;
  isPublic: boolean;
  quizId?: string | null;
  updatedAt?: number;
}

function makeId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? `q_${crypto.randomUUID()}`
    : `q_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

function createEmptyQuestion(): DraftQuestion {
  return {
    id: makeId(),
    type: "mcq",
    text: "",
    options: ["", "", "", ""],
    correctIndices: [0],
    timeLimitS: 20,
    imageUrl: null,
  };
}

interface LegacyStoredQuestion {
  id?: unknown;
  type?: unknown;
  text?: unknown;
  options?: unknown;
  correctIndex?: unknown;
  correctIndices?: unknown;
  timeLimitS?: unknown;
  imageUrl?: unknown;
}

/** Accepts both legacy drafts (correctIndex) and current drafts (correctIndices, type, imageUrl). */
function migrateStoredDraft(value: unknown): StoredDraft | null {
  if (!value || typeof value !== "object") return null;
  const draft = value as {
    title?: unknown;
    questions?: unknown;
    quizId?: unknown;
    quizType?: unknown;
    genre?: unknown;
    isPublic?: unknown;
  };
  if (typeof draft.title !== "string" || !Array.isArray(draft.questions)) return null;

  const questions: DraftQuestion[] = [];
  for (const raw of draft.questions) {
    if (!raw || typeof raw !== "object") return null;
    const item = raw as LegacyStoredQuestion;
    if (
      typeof item.id !== "string" ||
      typeof item.text !== "string" ||
      typeof item.timeLimitS !== "number" ||
      !Array.isArray(item.options) ||
      item.options.length < 2 ||
      !item.options.every((opt) => typeof opt === "string")
    ) {
      return null;
    }

    const type: DraftQuestionType =
      item.type === "tf" || item.type === "multi" || item.type === "image" || item.type === "mcq"
        ? item.type
        : "mcq";
    const options: string[] = type === "tf" ? ["True", "False"] : [...(item.options as string[])];

    let correctIndices: number[] = [];
    if (Array.isArray(item.correctIndices)) {
      correctIndices = item.correctIndices.filter(
        (idx): idx is number => typeof idx === "number" && idx >= 0 && idx < options.length,
      );
    } else if (
      typeof item.correctIndex === "number" &&
      item.correctIndex >= 0 &&
      item.correctIndex < options.length
    ) {
      correctIndices = [item.correctIndex];
    }
    if (correctIndices.length === 0) correctIndices = [0];
    if (type !== "multi") correctIndices = [correctIndices[0] ?? 0];

    questions.push({
      id: item.id,
      type,
      text: item.text,
      options,
      correctIndices,
      timeLimitS: item.timeLimitS,
      imageUrl: typeof item.imageUrl === "string" ? item.imageUrl : null,
    });
  }

  const parsedType = QuizTypeSchema.safeParse(draft.quizType);
  const parsedGenre = QuizGenreSchema.safeParse(draft.genre);

  return {
    title: draft.title,
    questions,
    quizType: parsedType.success ? parsedType.data : "trivia",
    genre: parsedGenre.success ? parsedGenre.data : "general",
    isPublic: typeof draft.isPublic === "boolean" ? draft.isPublic : false,
    quizId: typeof draft.quizId === "string" ? draft.quizId : null,
  };
}

type DraftStatus = "idle" | "restored" | "saving" | "saved";

export function QuizCreator() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editParam = searchParams.get("edit");
  const adminMode = searchParams.get("admin") === "1";

  const [title, setTitle] = useState("");
  const [quizType, setQuizType] = useState<QuizType>("trivia");
  const [genre, setGenre] = useState<QuizGenre>("general");
  const [isPublic, setIsPublic] = useState(false);
  const [questions, setQuestions] = useState<DraftQuestion[]>([]);
  const [quizId, setQuizId] = useState<string | null>(editParam);
  const draftKey = draftStorageKey(adminMode && quizId ? `admin:${quizId}` : quizId);
  const [ready, setReady] = useState(false);
  const [loadingRemote, setLoadingRemote] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [draftStatus, setDraftStatus] = useState<DraftStatus>("idle");
  const [saving, setSaving] = useState(false);
  const [hosting, setHosting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [attemptedSave, setAttemptedSave] = useState(false);
  const [previewIndex, setPreviewIndex] = useState(0);

  const didInitRef = useRef(false);

  // Hydrate from autosaved draft or remote quiz
  useEffect(() => {
    if (didInitRef.current) return;
    didInitRef.current = true;

    const ownerKey = getOwnerKey();
    const key = draftKey;
    const stored = migrateStoredDraft(readDraft<unknown>(key));

    if (stored) {
      setTitle(stored.title);
      setQuizType(stored.quizType);
      setGenre(stored.genre);
      setIsPublic(stored.isPublic);
      setQuestions(stored.questions.length > 0 ? stored.questions : [createEmptyQuestion()]);
      setQuizId(stored.quizId ?? editParam);
      setDraftStatus("restored");
      setReady(true);
      return;
    }

    if (editParam) {
      setQuizId(editParam);
      setLoadingRemote(true);
      const remoteQuiz = adminMode
        ? adminGetPublicQuiz(editParam)
        : getQuiz(editParam, ownerKey);
      void remoteQuiz
        .then((quiz) => {
          setTitle(quiz.title);
          setQuizType(quiz.quizType);
          setGenre(quiz.genre);
          setIsPublic(quiz.isPublic);
          setQuestions(
            quiz.questions.map((q) => {
              const type: DraftQuestionType = q.type;
              const options =
                type === "tf"
                  ? ["True", "False"]
                  : q.options.length >= 2
                    ? [...q.options]
                    : ["", "", "", ""];
              const correctIndices =
                type === "multi"
                  ? q.correct.length > 0
                    ? [...q.correct]
                    : [0]
                  : [Math.max(0, Math.min(q.correct[0] ?? 0, Math.max(0, options.length - 1)))];
              return {
                id: q.id || makeId(),
                type,
                text: q.text,
                options,
                correctIndices,
                timeLimitS: q.timeLimitS,
                imageUrl: q.imageUrl ?? null,
              };
            }),
          );
          setDraftStatus("idle");
          setReady(true);
        })
        .catch((err: unknown) => {
          setLoadError(err instanceof Error ? err.message : "Couldn't load that quiz.");
        })
        .finally(() => setLoadingRemote(false));
      return;
    }

    setQuestions([createEmptyQuestion()]);
    setReady(true);
  }, [adminMode, draftKey, editParam]);

  // Autosave draft with debounce
  useEffect(() => {
    if (!ready) return;
    setDraftStatus("saving");
    const timer = setTimeout(() => {
      writeDraft(draftKey, {
        title,
        questions,
        quizType,
        genre,
        isPublic,
        quizId,
        updatedAt: Date.now(),
      } satisfies StoredDraft);
      setDraftStatus("saved");
    }, 450);
    return () => clearTimeout(timer);
  }, [draftKey, ready, title, questions, quizId, quizType, genre, isPublic]);

  useEffect(() => {
    setPreviewIndex((idx) => Math.min(idx, Math.max(0, questions.length - 1)));
  }, [questions.length]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const totalSeconds = useMemo(
    () => questions.reduce((sum, q) => sum + q.timeLimitS + 3, 0),
    [questions],
  );

  const safePreviewIndex = Math.min(previewIndex, Math.max(0, questions.length - 1));
  const previewQuestion = questions[safePreviewIndex] ?? null;

  const updateQuestion = (id: string, patch: Partial<DraftQuestion>) => {
    setAttemptedSave(false);
    setQuestions((prev) => prev.map((q) => (q.id === id ? { ...q, ...patch } : q)));
  };

  const addQuestion = () => {
    const next = createEmptyQuestion();
    setQuestions((prev) => [...prev, next]);
    setPreviewIndex(questions.length);
    sound.play("join-pop", 0.5);
  };

  const deleteQuestion = (id: string) => {
    setQuestions((prev) => {
      if (prev.length <= 1) return prev;
      return prev.filter((q) => q.id !== id);
    });
    sound.play("whoosh", 0.4);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setQuestions((prev) => {
      const oldIndex = prev.findIndex((q) => q.id === active.id);
      const newIndex = prev.findIndex((q) => q.id === over.id);
      if (oldIndex < 0 || newIndex < 0) return prev;
      return arrayMove(prev, oldIndex, newIndex);
    });
  };

  const validateDraft = (): { data: QuizCreateInput | null; error: string | null } => {
    const ownerKey = getOwnerKey() || "owner_local_fallback";
    const payload: QuizCreateInput = {
      ownerKey,
      title: title.trim(),
      quizType,
      genre,
      isPublic,
      questions: questions.map((q) => ({
        type: q.type,
        text: q.text.trim(),
        imageUrl: q.type === "image" ? (q.imageUrl ?? undefined) : undefined,
        timeLimitS: q.timeLimitS,
        options: q.type === "tf" ? ["True", "False"] : q.options.map((o) => o.trim()),
        correct: Array.from(new Set(q.correctIndices)).sort((a, b) => a - b),
      })),
    };

    const parsed = QuizCreateSchema.safeParse(payload);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      if (!issue) {
        return { data: null, error: "Double-check your quiz and try again." };
      }
      const path = issue.path;
      let message: string = issue.message;

      if (path[0] === "title") {
        message = "Give your quiz a bold title first.";
      } else if (path[0] === "questions" && typeof path[1] === "number") {
        const qNum = path[1] + 1;
        if (path[2] === "text") {
          message = `Question ${qNum}: write the question before launching.`;
        } else if (path[2] === "options" && typeof path[3] === "number") {
          message = `Question ${qNum}: answer slot ${path[3] + 1} is empty - fill it or remove it.`;
        } else if (path[2] === "imageUrl") {
          message = `Question ${qNum}: upload an image for this picture round.`;
        } else if (path[2] === "correct") {
          message = `Question ${qNum}: mark which answer is right.`;
        } else {
          message = `Question ${qNum}: ${issue.message}`;
        }
      } else if (path[0] === "questions") {
        message = "Add at least one question to build this quiz.";
      }

      return { data: null, error: message };
    }
    return { data: parsed.data, error: null };
  };

  const persistQuiz = async (): Promise<Quiz | null> => {
    setError(null);
    setSuccess(null);
    setAttemptedSave(true);

    const validation = validateDraft();
    if (!validation.data) {
      setError(validation.error ?? "Double-check your questions and try again.");
      return null;
    }

    setSaving(true);
    try {
      const ownerKey = getOwnerKey();
      const input = validation.data;
      const updateInput = {
        title: input.title,
        quizType: input.quizType,
        genre: input.genre,
        isPublic: adminMode ? true : input.isPublic,
        questions: input.questions,
      };
      const saved =
        adminMode && quizId
          ? await adminUpdatePublicQuiz(quizId, updateInput)
          : quizId
            ? await updateQuiz(quizId, ownerKey, updateInput)
            : await createQuiz({ ...input, ownerKey });

      if (!quizId) {
        clearDraft(draftKey);
        setQuizId(saved.id);
        router.replace(`/host/new?edit=${encodeURIComponent(saved.id)}`, { scroll: false });
      }
      clearDraft(adminMode && saved.id ? draftStorageKey(`admin:${saved.id}`) : draftStorageKey(saved.id));
      setDraftStatus("saved");
      setAttemptedSave(false);
      return saved;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save the quiz. Try again?");
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleSaveToLibrary = async () => {
    if (saving || hosting) return;
    const saved = await persistQuiz();
    if (saved) {
      setSuccess(
        adminMode
          ? "Public quiz updated."
          : saved.isPublic
            ? "Saved to your crate and published to the public catalog!"
            : "Saved to your crate! Ready whenever you are.",
      );
    }
  };

  const handleHostThis = async () => {
    if (saving || hosting) return;
    const saved = await persistQuiz();
    if (!saved) return;

    setHosting(true);
    try {
      const socket = getSocketClient();
      await ensureSocketConnected(socket);
      const ack = await emitWithAck<RoomCreateAck>(socket, SOCKET_EVENTS.ROOM_CREATE, {
        quizId: saved.id,
        ownerKey: getOwnerKey(),
        settings: { autoAdvance: false, showLeaderboardEachRound: true },
      });
      if (!ack.ok) {
        throw new Error(ack.error.message);
      }
      setHostToken(ack.code, ack.hostToken);
      clearDraft(draftStorageKey(saved.id));
      router.push(`/host/${ack.code}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't open the room. Try again?");
    } finally {
      setHosting(false);
    }
  };

  const busy = saving || hosting;

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-[#b9a3f0]/10 bg-[#070511]/75 px-4 py-4 text-[#ece4fb] backdrop-blur-xl md:px-8">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3 md:gap-4">
            <Link
              href={adminMode ? "/admin" : "/host/library"}
              className="inline-flex min-h-11 items-center gap-2 rounded-[0.9rem_1.2rem_0.85rem_1.25rem/1.15rem_0.85rem_1.25rem_0.95rem] border-2 border-[#b9a3f0]/60 bg-[#1a1238]/75 px-3.5 py-2 font-display text-sm font-extrabold text-[#ece4fb] transition-colors hover:border-[#b9a3f0] hover:bg-[#241a4e]"
              style={{ boxShadow: "var(--shadow-xs)" }}
            >
              <ArrowLeft className="h-4 w-4" strokeWidth={2.75} />
              {adminMode ? "Admin Panel" : "Crate"}
            </Link>
            <h1 className="font-display text-3xl tracking-tight md:text-4xl">
              {adminMode ? "Edit Public Quiz" : "Quiz Builder"}
            </h1>
            <Badge
              tone={draftStatus === "saved" || draftStatus === "restored" ? "lime" : "sun"}
              tilt={-2}
            >
              {draftStatus === "restored"
                ? "Draft restored"
                : draftStatus === "saving"
                  ? "Saving draft…"
                  : draftStatus === "saved"
                    ? "Draft saved locally"
                    : "Autosave armed"}
            </Badge>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <UserMenu />
            <Button
              variant="paper"
              size="md"
              onClick={() => void handleSaveToLibrary()}
              disabled={busy || !ready}
            >
              <Save className="h-5 w-5" strokeWidth={2.75} />
              {saving && !hosting
                ? "Saving…"
                : adminMode
                  ? "Save Changes"
                  : "Save to Crate"}
            </Button>
            <Button
              variant="sun"
              size="md"
              onClick={() => void handleHostThis()}
              disabled={busy || !ready}
            >
              <Rocket className="h-5 w-5" strokeWidth={2.75} />
              {hosting ? "Opening Room…" : "Host This"}
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 md:px-8 md:py-10">
        {loadError ? (
          <Card tone="paper" className="mx-auto max-w-xl text-center">
            <h2 className="font-display text-3xl">That quiz slipped away.</h2>
            <p className="mt-2 font-bold text-ink/80">{loadError}</p>
            <div className="mt-5 flex justify-center">
              <Link href={adminMode ? "/admin" : "/host/library"}>
                <Button variant="sun" size="md">
                  {adminMode ? "Back to Admin Panel" : "Back to the Crate"}
                </Button>
              </Link>
            </div>
          </Card>
        ) : !ready || loadingRemote ? (
          <div className="flex min-h-64 flex-col items-center justify-center gap-4 p-8">
            <LottieSlot name="loading-dots" size={72} />
            <p className="font-display text-3xl font-extrabold">Loading the builder…</p>
          </div>
        ) : (
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
            <div className="space-y-6">
              <Card tone="sun" tilt={-1} className="p-4 md:p-6">
                <Input
                  label="Quiz title"
                  value={title}
                  onChange={(e) => {
                    setAttemptedSave(false);
                    setTitle(e.target.value);
                  }}
                  maxLength={120}
                  placeholder="Name your masterpiece…"
                  className="font-display text-2xl md:text-3xl"
                />
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-1.5 block font-display text-sm font-extrabold text-[#ece4fb]/90">
                      Quiz type
                    </span>
                    <select
                      value={quizType}
                      onChange={(event) => {
                        setAttemptedSave(false);
                        setQuizType(event.target.value as QuizType);
                      }}
                      className="min-h-12 w-full rounded-[1rem_1.3rem_0.95rem_1.35rem/1.25rem_0.95rem_1.35rem_1.05rem] border-2 border-[#b9a3f0]/45 bg-[#1a1238]/80 px-3.5 py-2 font-sans text-base font-bold text-[#ece4fb] focus:border-[#a78bfa] focus:bg-[#23164a] focus:outline-none"
                    >
                      {QUIZ_TYPE_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="mb-1.5 block font-display text-sm font-extrabold text-[#ece4fb]/90">
                      Genre
                    </span>
                    <select
                      value={genre}
                      onChange={(event) => {
                        setAttemptedSave(false);
                        setGenre(event.target.value as QuizGenre);
                      }}
                      className="min-h-12 w-full rounded-[1rem_1.3rem_0.95rem_1.35rem/1.25rem_0.95rem_1.35rem_1.05rem] border-2 border-[#b9a3f0]/45 bg-[#1a1238]/80 px-3.5 py-2 font-sans text-base font-bold text-[#ece4fb] focus:border-[#a78bfa] focus:bg-[#23164a] focus:outline-none"
                    >
                      {QUIZ_GENRE_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isPublic}
                  disabled={adminMode}
                  onClick={() => {
                    if (!adminMode) setIsPublic((prev) => !prev);
                  }}
                  className="mt-4 flex w-full cursor-pointer items-center justify-between gap-4 rounded-[1.1rem_1.4rem_1.05rem_1.45rem/1.35rem_1.05rem_1.45rem_1.15rem] border-2 border-[#b9a3f0]/35 bg-[#1a1238]/60 px-3.5 py-3 text-left transition-colors hover:border-[#b9a3f0]/70 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#e6dcfb] disabled:cursor-not-allowed disabled:opacity-70"
                >
                  <span className="min-w-0">
                    <span className="block font-display text-base font-extrabold text-[#ece4fb]">
                      Public catalog
                    </span>
                    <span className="mt-1 block font-sans text-sm font-semibold text-[#ece4fb]/75">
                      {adminMode
                        ? "Admin edits keep this quiz published in the public catalog."
                        : "Publish this quiz so anyone can find and host it from /browse."}
                    </span>
                  </span>
                  <span
                    className={
                      isPublic
                        ? "relative flex h-9 w-16 shrink-0 items-center rounded-[0.9rem_1.15rem_0.85rem_1.2rem/1.1rem_0.85rem_1.2rem_0.95rem] border-[2.5px] border-[#8b5cf6]/60 bg-[#1b1238]/90 shadow-[0_2px_0_rgba(3,2,8,0.5)]"
                        : "relative flex h-9 w-16 shrink-0 items-center rounded-[0.9rem_1.15rem_0.85rem_1.2rem/1.1rem_0.85rem_1.2rem_0.95rem] border-[2.5px] border-[#b9a3f0]/60 bg-[#1a1238] shadow-[inset_0_2px_5px_rgba(8,3,20,0.5)]"
                    }
                  >
                    <motion.span
                      animate={{ x: isPublic ? 33 : 3 }}
                      transition={{ type: "spring", stiffness: 420, damping: 24 }}
                      className="block h-6 w-6 rotate-3 rounded-[0.5rem_0.65rem_0.45rem_0.7rem/0.65rem_0.45rem_0.7rem_0.5rem] border-2 border-[#8b5cf6]/60 bg-[#26102a]/90 shadow-[0_2px_0_rgba(3,2,8,0.5)]"
                    />
                  </span>
                </button>
                <p className="mt-3 font-display text-base font-bold text-[#ece4fb]/85">
                  {questions.length} {questions.length === 1 ? "question" : "questions"} on deck ·
                  roughly {Math.round(totalSeconds / 60)} min of chaos
                </p>
              </Card>

              <AnimatePresence mode="popLayout">
                {error ? (
                  <motion.div
                    key="error-banner"
                    role="alert"
                    initial={{ opacity: 0, scale: 0.95, rotate: -1 }}
                    animate={{ opacity: 1, scale: 1, rotate: 0 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    transition={{ type: "spring", stiffness: 420, damping: 24 }}
                    className="flex items-start justify-between gap-3 rounded-[1.1rem_1.4rem_1.05rem_1.45rem/1.35rem_1.05rem_1.45rem_1.15rem] border-[2.5px] border-[#8b5cf6]/60 bg-[#26102a]/90 p-4 font-display font-extrabold text-[#ffe1e8] shadow-[0_2px_0_rgba(3,2,8,0.5)]"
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
                    key="success-banner"
                    role="status"
                    initial={{ opacity: 0, scale: 0.95, rotate: 1 }}
                    animate={{ opacity: 1, scale: 1, rotate: 0 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    transition={{ type: "spring", stiffness: 420, damping: 24 }}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-[1.1rem_1.4rem_1.05rem_1.45rem/1.35rem_1.05rem_1.45rem_1.15rem] border-[2.5px] border-[#8b5cf6]/60 bg-[#1b1238]/90 p-4 font-display font-extrabold text-[#dbeafe] shadow-[0_2px_0_rgba(3,2,8,0.5)]"
                  >
                    <span>{success}</span>
                    <Link href={adminMode ? "/admin" : "/host/library"} className="underline">
                      {adminMode ? "Back to Admin Panel →" : "Open the Crate →"}
                    </Link>
                  </motion.div>
                ) : null}
              </AnimatePresence>

              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleDragEnd}
              >
                <SortableContext
                  items={questions.map((q) => q.id)}
                  strategy={verticalListSortingStrategy}
                >
                  <div className="space-y-6">
                    <AnimatePresence initial={false}>
                      {questions.map((question, idx) => (
                        <QuestionEditorCard
                          key={question.id}
                          question={question}
                          index={idx}
                          canDelete={questions.length > 1}
                          highlightEmpty={attemptedSave}
                          onFocusCard={() => setPreviewIndex(idx)}
                          onChange={(patch) => updateQuestion(question.id, patch)}
                          onDelete={() => deleteQuestion(question.id)}
                        />
                      ))}
                    </AnimatePresence>
                  </div>
                </SortableContext>
              </DndContext>

              <motion.div
                layout
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.99 }}
                transition={{ type: "spring", stiffness: 420, damping: 24 }}
              >
                <Button
                  variant="lime"
                  size="lg"
                  onClick={addQuestion}
                  className="w-full border-solid"
                >
                  <Plus className="h-6 w-6" strokeWidth={3} />
                  Add Another Question
                </Button>
              </motion.div>
            </div>

            <aside className="space-y-5 lg:sticky lg:top-6 lg:self-start">
              <QuizPreviewCard
                title={title}
                question={previewQuestion}
                questionIndex={safePreviewIndex}
                totalQuestions={Math.max(1, questions.length)}
                onPrev={() =>
                  setPreviewIndex((idx) => Math.max(0, Math.min(idx, questions.length - 1) - 1))
                }
                onNext={() =>
                  setPreviewIndex((idx) =>
                    Math.min(
                      Math.max(0, questions.length - 1),
                      Math.min(idx, questions.length - 1) + 1,
                    ),
                  )
                }
              />

              <div className="paper-card relative rotate-[1.2deg] p-4">
                <span
                  aria-hidden="true"
                  className="tape -top-3 left-1/2 -ml-8 !w-16 !bg-[#101a33]/90"
                />
                <h2 className="font-display text-xl font-extrabold text-[#e6dcfb]">Builder tips</h2>
                <ul className="mt-2 space-y-1.5 font-sans text-sm font-bold text-[#e6dcfb]/85">
                  <li>• Tap a colored shape to pick the right answer.</li>
                  <li>• Grab the yellow handle to drag questions into order.</li>
                  <li>• Every keystroke autosaves to this browser.</li>
                </ul>
              </div>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
