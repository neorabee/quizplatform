"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Eye,
  Heart,
  LogIn,
  Pencil,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Users,
} from "lucide-react";
import type { AuthUser, PublicQuizListing } from "@quizblast/shared";
import { adminDeletePublicQuiz, listAdminPublicQuizzes, listAdminUsers, ApiError } from "@/lib/api";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { UserMenu } from "@/components/auth/UserMenu";
import { useAuth } from "@/components/auth/AuthProvider";

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Unknown";
  return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

export function AdminClient() {
  const { user, checking } = useAuth();
  const isAdmin = Boolean(user?.isAdmin);

  const [users, setUsers] = useState<AuthUser[]>([]);
  const [quizzes, setQuizzes] = useState<PublicQuizListing[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const load = useCallback(
    async (mode: "initial" | "refresh" = "initial") => {
      if (!isAdmin) return;
      if (mode === "refresh") setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const [nextUsers, nextQuizzes] = await Promise.all([
          listAdminUsers(),
          listAdminPublicQuizzes(),
        ]);
        setUsers(nextUsers);
        setQuizzes(nextQuizzes);
      } catch (err) {
        setError(
          err instanceof ApiError ? err.message : "Couldn't load admin data right now. Try again?",
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isAdmin],
  );

  useEffect(() => {
    if (checking) return;
    if (!isAdmin) {
      setUsers([]);
      setQuizzes([]);
      setLoading(false);
      setRefreshing(false);
      setConfirmId(null);
      return;
    }
    void load();
  }, [checking, isAdmin, load]);

  const totals = useMemo(
    () => ({
      views: quizzes.reduce((sum, quiz) => sum + quiz.viewCount, 0),
      likes: quizzes.reduce((sum, quiz) => sum + quiz.likeCount, 0),
    }),
    [quizzes],
  );

  const handleDelete = async (quiz: PublicQuizListing) => {
    if (!isAdmin || deletingId) return;
    setDeletingId(quiz.id);
    setError(null);
    setNotice(null);
    try {
      await adminDeletePublicQuiz(quiz.id);
      setQuizzes((current) => current.filter((item) => item.id !== quiz.id));
      setConfirmId(null);
      setNotice(`Deleted public quiz "${quiz.title}".`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't delete that quiz. Try again?");
    } finally {
      setDeletingId(null);
    }
  };

  if (checking) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4 text-[#ece4fb]">
        <p role="status" className="font-display text-2xl font-extrabold">
          Checking admin access…
        </p>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center px-4 py-10 text-[#ece4fb]">
        <Card tone="ink" tilt={-1} className="w-full max-w-md text-center">
          <Badge tone="sun" tilt={-2}>
            <ShieldCheck className="h-4 w-4" strokeWidth={2.9} />
            Admin Area
          </Badge>
          <h1 className="mt-4 font-display text-4xl leading-none font-extrabold">
            Sign in as admin.
          </h1>
          <p className="mt-3 font-sans font-bold text-[#ece4fb]/80">
            This dashboard is only available to signed-in administrator accounts.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href="/login?next=%2Fadmin">
              <Button variant="primary" size="md">
                <LogIn className="h-5 w-5" strokeWidth={2.9} />
                Sign In
              </Button>
            </Link>
            <Link href="/">
              <Button variant="paper" size="md">
                <ArrowLeft className="h-5 w-5" strokeWidth={2.75} />
                Home
              </Button>
            </Link>
          </div>
        </Card>
      </main>
    );
  }

  if (!user.isAdmin) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center px-4 py-10 text-[#ece4fb]">
        <Card tone="hot-pink" tilt={1} className="w-full max-w-md text-center">
          <Badge tone="wrong" tilt={-2}>
            <ShieldCheck className="h-4 w-4" strokeWidth={2.9} />
            Admins Only
          </Badge>
          <h1 className="mt-4 font-display text-4xl leading-none font-extrabold">
            You don&apos;t have access.
          </h1>
          <p className="mt-3 font-sans font-bold text-[#ece4fb]/85">
            Signed in as <span className="font-display font-extrabold">{user.username}</span>. Only
            administrator accounts can open the admin panel.
          </p>
          <div className="mt-6 flex justify-center">
            <Link href="/">
              <Button variant="paper" size="md">
                <ArrowLeft className="h-5 w-5" strokeWidth={2.75} />
                Back Home
              </Button>
            </Link>
          </div>
        </Card>
      </main>
    );
  }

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
            <h1 className="font-display text-3xl tracking-tight md:text-4xl">Admin Panel</h1>
            <Badge tone="sky" tilt={-2}>
              <ShieldCheck className="h-4 w-4" strokeWidth={2.9} />
              Admin
            </Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void load("refresh")}
              disabled={refreshing || loading}
              aria-label={refreshing ? "Refreshing admin data" : "Refresh admin data"}
              title="Refresh"
              className="inline-flex h-12 w-14 shrink-0 cursor-pointer items-center justify-center rounded-[0.9rem_1.15rem_0.85rem_1.2rem/1.1rem_0.85rem_1.2rem_0.95rem] border-2 border-[#b9a3f0]/60 bg-[#1a1238]/80 text-[#ece4fb] transition-colors hover:border-[#b9a3f0] hover:bg-[#241a4e] disabled:cursor-default disabled:opacity-70"
            >
              <RefreshCw
                className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
                strokeWidth={2.75}
              />
            </button>
            <UserMenu />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 md:px-8 md:py-10">
        {error ? (
          <div
            role="alert"
            className="mb-6 rounded-[1.1rem_1.4rem_1.05rem_1.45rem/1.35rem_1.05rem_1.45rem_1.15rem] border-[2.5px] border-[#8b5cf6]/60 bg-[#26102a]/90 p-4 font-display font-extrabold text-[#ffe1e8] shadow-[0_2px_0_rgba(3,2,8,0.5)]"
          >
            {error}
          </div>
        ) : null}
        {notice ? (
          <div
            role="status"
            className="mb-6 rounded-[1.1rem_1.4rem_1.05rem_1.45rem/1.35rem_1.05rem_1.45rem_1.15rem] border-[2.5px] border-[#8b5cf6]/60 bg-[#1b1238]/90 p-4 font-display font-extrabold text-[#dbeafe] shadow-[0_2px_0_rgba(3,2,8,0.5)]"
          >
            {notice}
          </div>
        ) : null}

        <section aria-label="Admin overview" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card tone="sky" tilt={-1}>
            <div className="flex items-center gap-2 font-display text-sm font-extrabold text-[#ece4fb]/80">
              <Users className="h-4 w-4" strokeWidth={2.9} />
              Accounts
            </div>
            <p className="mt-2 font-display text-4xl font-extrabold">
              {loading ? "…" : users.length.toLocaleString()}
            </p>
          </Card>
          <Card tone="violet" tilt={1}>
            <div className="flex items-center gap-2 font-display text-sm font-extrabold text-[#ece4fb]/80">
              <ShieldCheck className="h-4 w-4" strokeWidth={2.9} />
              Public Quizzes
            </div>
            <p className="mt-2 font-display text-4xl font-extrabold">
              {loading ? "…" : quizzes.length.toLocaleString()}
            </p>
          </Card>
          <Card tone="sun" tilt={-1}>
            <div className="flex items-center gap-2 font-display text-sm font-extrabold text-[#ece4fb]/85">
              <Eye className="h-4 w-4" strokeWidth={2.9} />
              Total Views
            </div>
            <p className="mt-2 font-display text-4xl font-extrabold">
              {loading ? "…" : totals.views.toLocaleString()}
            </p>
          </Card>
          <Card tone="hot-pink" tilt={1}>
            <div className="flex items-center gap-2 font-display text-sm font-extrabold text-[#ece4fb]/85">
              <Heart className="h-4 w-4" strokeWidth={2.9} />
              Total Likes
            </div>
            <p className="mt-2 font-display text-4xl font-extrabold">
              {loading ? "…" : totals.likes.toLocaleString()}
            </p>
          </Card>
        </section>

        <section aria-labelledby="admin-users-heading" className="mt-10">
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <h2
              id="admin-users-heading"
              className="font-display text-3xl font-extrabold text-[#ece4fb]"
            >
              Users
            </h2>
            <Badge tone="sky" tilt={-1}>
              {users.length} {users.length === 1 ? "account" : "accounts"}
            </Badge>
          </div>
          <div className="overflow-x-auto rounded-[1.4rem] border-2 border-[#b9a3f0]/35 bg-[#1a1238]/80">
            <table className="w-full min-w-[42rem] border-collapse text-left">
              <caption className="sr-only">All registered user accounts</caption>
              <thead>
                <tr className="border-b border-[#b9a3f0]/25 font-display text-sm text-[#ece4fb]/80">
                  <th scope="col" className="px-4 py-3">
                    Username
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Role
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Account ID
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Joined
                  </th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-4 py-6 text-center font-display font-extrabold text-[#ece4fb]/75"
                    >
                      Loading users…
                    </td>
                  </tr>
                ) : users.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-4 py-6 text-center font-display font-extrabold text-[#ece4fb]/75"
                    >
                      No users found.
                    </td>
                  </tr>
                ) : (
                  users.map((account) => (
                    <tr key={account.id} className="border-b border-[#b9a3f0]/10 last:border-b-0">
                      <td className="px-4 py-3 font-display text-lg font-extrabold text-[#ece4fb]">
                        {account.username}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={account.isAdmin ? "sun" : "paper"}>
                          {account.isAdmin ? "Admin" : "User"}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-[#ece4fb]/75">
                        {account.id}
                      </td>
                      <td className="px-4 py-3 font-sans text-sm font-bold text-[#ece4fb]/80">
                        {formatDate(account.createdAt)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section aria-labelledby="admin-quizzes-heading" className="mt-10">
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <h2
              id="admin-quizzes-heading"
              className="font-display text-3xl font-extrabold text-[#ece4fb]"
            >
              Public Quizzes
            </h2>
            <Badge tone="hot-pink" tilt={1}>
              {quizzes.length} {quizzes.length === 1 ? "quiz" : "quizzes"}
            </Badge>
          </div>

          {loading ? (
            <Card tone="ink">
              <p className="text-center font-display text-xl font-extrabold text-[#ece4fb]/80">
                Loading public quizzes…
              </p>
            </Card>
          ) : quizzes.length === 0 ? (
            <Card tone="ink">
              <p className="text-center font-display text-xl font-extrabold text-[#ece4fb]/80">
                No public quizzes right now.
              </p>
            </Card>
          ) : (
            <ul className="grid gap-4">
              {quizzes.map((quiz) => (
                <li key={quiz.id}>
                  <Card tone="ink" className="flex flex-wrap items-center justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <h3 className="break-words font-display text-2xl font-extrabold text-[#ece4fb]">
                        {quiz.title}
                      </h3>
                      <p className="mt-1 font-sans text-sm font-bold text-[#ece4fb]/75">
                        {quiz.quizType} · {quiz.genre} · {quiz.questionCount}{" "}
                        {quiz.questionCount === 1 ? "question" : "questions"} · created{" "}
                        {formatDate(quiz.createdAt)}
                      </p>
                      <p className="mt-2 flex flex-wrap items-center gap-4 font-mono text-sm text-[#ece4fb]/80">
                        <span className="inline-flex items-center gap-1.5">
                          <Eye className="h-4 w-4" strokeWidth={2.7} />
                          {quiz.viewCount.toLocaleString()} views
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Heart className="h-4 w-4" strokeWidth={2.7} />
                          {quiz.likeCount.toLocaleString()} likes
                        </span>
                        <span className="text-[#ece4fb]/50">{quiz.id}</span>
                      </p>
                    </div>

                    {confirmId === quiz.id ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-sm font-extrabold text-[#fda4af]">
                          Delete permanently?
                        </span>
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => void handleDelete(quiz)}
                          disabled={deletingId === quiz.id}
                        >
                          <Trash2 className="h-4 w-4" strokeWidth={2.9} />
                          {deletingId === quiz.id ? "Deleting…" : "Yes, Delete"}
                        </Button>
                        <Button
                          variant="paper"
                          size="sm"
                          onClick={() => setConfirmId(null)}
                          disabled={deletingId === quiz.id}
                        >
                          Cancel
                        </Button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/host/new?edit=${encodeURIComponent(quiz.id)}&admin=1`}
                          aria-label={`Edit public quiz ${quiz.title}`}
                        >
                          <Button variant="sky" size="md">
                            <Pencil className="h-5 w-5" strokeWidth={2.8} />
                            Edit
                          </Button>
                        </Link>
                        <Button
                          variant="danger"
                          size="md"
                          onClick={() => {
                            setNotice(null);
                            setError(null);
                            setConfirmId(quiz.id);
                          }}
                        >
                          <Trash2 className="h-5 w-5" strokeWidth={2.8} />
                          Delete
                        </Button>
                      </div>
                    )}
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
