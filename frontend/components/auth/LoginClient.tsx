"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "motion/react";
import { ArrowLeft, ArrowRight, ShieldCheck, UserRound } from "lucide-react";
import { LoginRequestSchema, MAX_PASSWORD_LENGTH } from "@quizblast/shared";
import { sound } from "@/lib/sound";
import { SPRING_BOUNCY, useReducedMotionPreference } from "@/lib/motion";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { FloatingShapes } from "@/components/fx/FloatingShapes";
import { Sparkle, Squiggle } from "@/components/fx/Doodles";
import { useAuth } from "./AuthProvider";

function resolveNextTarget(raw: string | null): string {
  if (!raw) return "/";
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/login")) return "/";
  return raw;
}

export function LoginClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const reduced = useReducedMotionPreference();
  const { user, checking, signIn, signOut } = useAuth();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const nextTarget = resolveNextTarget(searchParams.get("next"));

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    const parsed = LoginRequestSchema.safeParse({ username, password });
    if (!parsed.success) {
      const issues = parsed.error.issues;
      setUsernameError(issues.find((issue) => issue.path[0] === "username")?.message ?? null);
      setPasswordError(issues.find((issue) => issue.path[0] === "password")?.message ?? null);
      setFormError(null);
      setErrorKey((k) => k + 1);
      sound.play("wrong", 0.45);
      return;
    }

    setSubmitting(true);
    setUsernameError(null);
    setPasswordError(null);
    setFormError(null);
    try {
      await signIn(parsed.data.username, parsed.data.password);
      sound.play("join-pop", 0.6);
      router.replace(nextTarget);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Couldn't sign in right now. Try again?");
      setErrorKey((k) => k + 1);
      sound.play("wrong", 0.45);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSwitchAccount = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <main className="relative flex min-h-screen flex-col overflow-hidden px-4 py-5 text-[#ece4fb] sm:px-6 md:px-10">
      <FloatingShapes className="hidden lg:block" />

      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-2 rounded-[0.9rem_1.2rem_0.85rem_1.25rem/1.15rem_0.85rem_1.25rem_0.95rem] border-2 border-[#b9a3f0]/60 bg-[#1a1238]/75 px-3.5 py-2 font-display text-sm font-extrabold text-[#ece4fb] transition-colors hover:border-[#b9a3f0] hover:bg-[#241a4e] focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#e6dcfb]"
          style={{ boxShadow: "var(--shadow-xs)" }}
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={2.75} />
          Home
        </Link>
        <Badge tone="sun" tilt={2}>
          <Sparkle className="h-4 w-4" color="#ff4d9d" />
          Player Account
        </Badge>
      </header>

      <section className="relative z-10 mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center py-10">
        {checking ? (
          <div className="paper-card relative w-full rotate-[-0.8deg] p-8 text-center">
            <span
              aria-hidden="true"
              className="tape -top-3 left-1/2 -ml-9 !w-18 !bg-[#101a33]/90"
            />
            <p role="status" className="font-display text-2xl font-extrabold text-[#e6dcfb]">
              Checking your badge…
            </p>
          </div>
        ) : user ? (
          <motion.div
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 18, rotate: 1.5, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, rotate: -0.8, scale: 1 }}
            transition={reduced ? { duration: 0.16 } : SPRING_BOUNCY}
            className="paper-card relative w-full p-6 text-center sm:p-8"
          >
            <span
              aria-hidden="true"
              className="tape -top-3 left-1/2 -ml-9 !w-18 !bg-[#1b1238]/90"
            />
            <Badge tone="lime" tilt={-2}>
              Signed In
            </Badge>
            <div className="mx-auto mt-4 flex h-16 w-16 -rotate-3 items-center justify-center rounded-[1.3rem_1.6rem_1.2rem_1.7rem/1.5rem_1.2rem_1.7rem_1.35rem] border-[2.5px] border-[#8b5cf6]/60 bg-[#101a33]/90 font-display text-3xl font-extrabold text-[#dbeafe] shadow-[0_2px_0_rgba(3,2,8,0.5)]">
              {user.username.slice(0, 1).toUpperCase()}
            </div>
            <h1 className="mt-4 font-display text-4xl leading-none font-extrabold text-[#e6dcfb] sm:text-5xl">
              You&apos;re in as <span className="break-words text-[#c4b5fd]">{user.username}</span>
            </h1>
            <p className="mt-3 font-sans text-base font-bold text-[#e6dcfb]/80">
              Your quizzes and hosted game history are tied to this account.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Link href="/host/library">
                <Button variant="primary" size="md">
                  Open Quiz Crate
                  <ArrowRight className="h-5 w-5" strokeWidth={2.9} />
                </Button>
              </Link>
              {user.isAdmin ? (
                <Link href="/admin">
                  <Button variant="sky" size="md">
                    <ShieldCheck className="h-5 w-5" strokeWidth={2.9} />
                    Admin Panel
                  </Button>
                </Link>
              ) : null}
              <Button
                variant="paper"
                size="md"
                onClick={() => void handleSwitchAccount()}
                disabled={signingOut}
              >
                <UserRound className="h-5 w-5" strokeWidth={2.75} />
                {signingOut ? "Switching…" : "Switch Account"}
              </Button>
            </div>
          </motion.div>
        ) : (
          <motion.div
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 18, rotate: 1.5, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, rotate: -0.8, scale: 1 }}
            transition={reduced ? { duration: 0.16 } : SPRING_BOUNCY}
            className="paper-card relative w-full p-6 text-[#e6dcfb] sm:p-8"
          >
            <span
              aria-hidden="true"
              className="tape -top-3 left-1/2 -ml-9 !w-18 !bg-[#1b1238]/90"
            />

            <div className="text-center">
              <Badge tone="hot-pink" tilt={-2}>
                <UserRound className="h-4 w-4" strokeWidth={2.9} />
                Sign In
              </Badge>
              <h1 className="mt-4 font-display text-4xl leading-[0.95] font-extrabold tracking-tight sm:text-5xl">
                Claim your quiz badge.
              </h1>
              <Squiggle className="mx-auto mt-2 h-2.5 w-36" color="#ff4d9d" />
              <p className="mx-auto mt-3 max-w-sm font-sans text-base font-bold text-[#e6dcfb]/80">
                Choose a username and password so your quizzes and hosted games stay yours.
              </p>
            </div>

            <form onSubmit={(event) => void handleSubmit(event)} className="mt-6 space-y-3">
              <Input
                label="Username"
                value={username}
                onChange={(event) => {
                  setUsername(event.target.value);
                  if (usernameError) setUsernameError(null);
                  if (formError) setFormError(null);
                }}
                placeholder="e.g. QuizWizard"
                autoComplete="username"
                maxLength={24}
                error={usernameError ?? undefined}
                shakeKey={errorKey}
                disabled={submitting}
                aria-describedby="username-hint"
              />
              <p id="username-hint" className="font-sans text-sm font-semibold text-[#e6dcfb]/70">
                2 to 24 characters. Letters, numbers, spaces, dots, dashes or underscores.
              </p>

              <Input
                label="Password"
                type="password"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (passwordError) setPasswordError(null);
                  if (formError) setFormError(null);
                }}
                placeholder="At least 6 characters"
                autoComplete="current-password"
                maxLength={MAX_PASSWORD_LENGTH}
                error={passwordError ?? undefined}
                shakeKey={errorKey}
                disabled={submitting}
                aria-describedby="password-hint"
              />
              <p id="password-hint" className="font-sans text-sm font-semibold text-[#e6dcfb]/70">
                6 to {MAX_PASSWORD_LENGTH} characters. New username? This sets your password.
              </p>

              {formError ? (
                <p
                  role="alert"
                  className="rounded-[1.1rem_1.4rem_1.05rem_1.45rem/1.35rem_1.05rem_1.45rem_1.15rem] border-[2.5px] border-[#8b5cf6]/60 bg-[#26102a]/90 px-4 py-2.5 font-display text-sm font-extrabold text-[#ffe1e8] shadow-[0_2px_0_rgba(3,2,8,0.5)]"
                >
                  {formError}
                </p>
              ) : null}

              <div className="pt-2">
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  disabled={submitting}
                  className="w-full"
                >
                  {submitting ? "Signing In…" : "Sign In"}
                  <ArrowRight className="h-5 w-5" strokeWidth={3} />
                </Button>
              </div>
            </form>

            <p className="mt-5 text-center font-sans text-sm font-bold text-[#e6dcfb]/75">
              Just here to play a room?{" "}
              <Link
                href={nextTarget}
                className="text-[#c4b5fd] underline decoration-2 underline-offset-2 hover:text-[#be185d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7e22ce]"
              >
                Skip sign-in and keep going
              </Link>
            </p>
          </motion.div>
        )}

        <p className="mt-6 max-w-md text-center font-sans text-sm font-bold text-[#ece4fb]/75">
          Signing in moves any quizzes you made as a guest on this browser into your account.
        </p>
      </section>
    </main>
  );
}
