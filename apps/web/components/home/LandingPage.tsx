"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { ArrowRight, Compass, History as HistoryIcon, Rocket } from "lucide-react";
import { checkRoomCode } from "@/lib/api";
import { sound } from "@/lib/sound";
import { SPRING_BOUNCY, useReducedMotionPreference } from "@/lib/motion";
import { PinInput } from "@/components/ui/PinInput";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { FloatingShapes } from "@/components/fx/FloatingShapes";

const HEADLINE_WORDS = ["Quiz", "Blast"];
const STAGGER_PARENT = {
  hidden: {},
  show: {
    transition: {
      staggerChildren: 0.085,
    },
  },
};

export function LandingPage() {
  const router = useRouter();
  const reduced = useReducedMotionPreference();
  const [pin, setPin] = useState("");
  const [hasError, setHasError] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState(0);
  const [flashKey, setFlashKey] = useState(0);
  const [checking, setChecking] = useState(false);
  const attemptLockRef = useRef(false);

  const triggerError = (message: string) => {
    sound.play("wrong", 0.55);
    setHasError(true);
    setErrorMessage(message);
    setErrorKey((k) => k + 1);
    setFlashKey((k) => k + 1);
  };

  const attemptJoin = async (rawPin?: string) => {
    if (attemptLockRef.current || checking) return;
    const code = (rawPin ?? pin).replace(/\D/g, "");
    if (code.length !== 6) {
      triggerError("Six digits, champ. Slam in the whole code.");
      return;
    }

    attemptLockRef.current = true;
    setChecking(true);
    setHasError(false);
    setErrorMessage(null);

    try {
      const result = await checkRoomCode(code);
      if (!result.exists) {
        triggerError("That code's not live. Double-check it?");
        return;
      }
      if (result.phase === "ENDED") {
        triggerError("That game already wrapped. Ask the host for a fresh room?");
        return;
      }
      if (result.locked) {
        triggerError("That room's locked tight right now. Knock on the host's door?");
        return;
      }
      sound.play("whoosh", 0.5);
      router.push(`/join/${code}`);
    } catch (err) {
      triggerError(err instanceof Error ? err.message : "That code's not live. Double-check it?");
    } finally {
      attemptLockRef.current = false;
      setChecking(false);
    }
  };

  return (
    <main className="relative flex min-h-screen flex-col overflow-hidden bg-paper px-4 py-5 sm:px-6 md:px-10">
      <FloatingShapes />

      {flashKey > 0 ? (
        <motion.div
          key={`flash-${flashKey}`}
          aria-hidden="true"
          initial={{ opacity: 0.45 }}
          animate={{ opacity: 0 }}
          transition={{ duration: 0.45, ease: "easeOut" }}
          className="pointer-events-none fixed inset-0 z-30 bg-wrong"
        />
      ) : null}

      <header className="relative z-10 mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3">
        <Badge tone="hot-pink" tilt={-2}>
          Live Party Quiz
        </Badge>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/browse"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border-[3px] border-ink bg-sun px-3.5 py-2 font-display text-sm tracking-wider text-ink uppercase"
            style={{ boxShadow: "3px 3px 0px var(--ink)" }}
          >
            <Compass className="h-4 w-4" strokeWidth={2.75} />
            Browse Rooms
          </Link>
          <Link
            href="/history"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border-[3px] border-ink bg-sky px-3.5 py-2 font-display text-sm tracking-wider text-ink uppercase"
            style={{ boxShadow: "3px 3px 0px var(--ink)" }}
          >
            <HistoryIcon className="h-4 w-4" strokeWidth={2.75} />
            History
          </Link>
          <Link
            href="/host/library"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border-[3px] border-ink bg-paper px-3.5 py-2 font-display text-sm tracking-wider text-ink uppercase"
            style={{ boxShadow: "3px 3px 0px var(--ink)" }}
          >
            <Rocket className="h-4 w-4" strokeWidth={2.75} />
            Hosting? Open the Vault
          </Link>
        </div>
      </header>

      <section className="relative z-10 mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center py-8 text-center md:py-12">
        <motion.h1
          variants={STAGGER_PARENT}
          initial="hidden"
          animate="show"
          className="font-display text-6xl leading-[0.92] tracking-tight text-ink sm:text-7xl md:text-8xl"
        >
          {HEADLINE_WORDS.map((word, idx) => (
            <motion.span
              key={word}
              variants={{
                hidden: {
                  opacity: 0,
                  y: reduced ? 0 : 26,
                  rotate: reduced ? 0 : idx === 0 ? -4 : 3,
                },
                show: { opacity: 1, y: 0, rotate: idx === 0 ? -1.5 : 1.5 },
              }}
              transition={reduced ? { duration: 0.16 } : SPRING_BOUNCY}
              className="mr-3 inline-block sm:mr-4"
              style={{
                textShadow: "4px 4px 0 var(--sun)",
              }}
            >
              {word}
            </motion.span>
          ))}
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: reduced ? 0 : 0.12, duration: 0.3 }}
          className="mt-4 max-w-xl text-lg font-extrabold text-ink/85 md:text-2xl"
        >
          Got a code? Slam it in.
        </motion.p>
        <p className="mt-1 max-w-lg text-base font-bold text-ink/65">
          No app. No signup. Just six digits between you and the leaderboard.
        </p>

        <motion.div
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: 24, rotate: -1.5, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, rotate: 0, scale: 1 }}
          transition={reduced ? { duration: 0.16 } : SPRING_BOUNCY}
          className="mt-8 w-full max-w-2xl rounded-3xl border-4 border-ink bg-paper p-5 sm:p-8"
          style={{ boxShadow: "8px 8px 0px var(--ink)" }}
        >
          <p className="mb-4 font-display text-sm tracking-[0.2em] text-ink/70 uppercase">
            Enter Room PIN
          </p>

          <PinInput
            value={pin}
            onChange={(next) => {
              setPin(next);
              if (hasError) {
                setHasError(false);
                setErrorMessage(null);
              }
            }}
            onComplete={(completePin) => {
              void attemptJoin(completePin);
            }}
            error={hasError}
            errorKey={errorKey}
            disabled={checking}
          />

          <div className="mt-5 min-h-7">
            {errorMessage ? (
              <motion.p
                key={`msg-${errorKey}`}
                role="alert"
                initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.92, y: -4 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={SPRING_BOUNCY}
                className="font-display text-base text-wrong md:text-lg"
              >
                {errorMessage}
              </motion.p>
            ) : (
              <p className="font-mono text-xs font-bold text-ink/55 uppercase">
                Tip: type or paste all 6 digits — it fires automatically.
              </p>
            )}
          </div>

          <div className="mt-5 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
            <Button
              variant="primary"
              size="xl"
              pill
              disabled={checking}
              onClick={() => void attemptJoin()}
              className="w-full sm:w-auto sm:min-w-64"
            >
              {checking ? "Checking the code…" : "Slam It In"}
              <ArrowRight className="h-6 w-6" strokeWidth={3} />
            </Button>
          </div>
        </motion.div>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-4 text-sm font-extrabold text-ink/75">
          <span>Running the show instead?</span>
          <Link
            href="/host/new"
            className="underline decoration-[3px] decoration-hot-pink underline-offset-4 hover:text-hot-pink"
          >
            Forge a quiz
          </Link>
          <span aria-hidden="true">·</span>
          <Link
            href="/host/library"
            className="underline decoration-[3px] decoration-sky underline-offset-4 hover:text-violet"
          >
            Open your vault
          </Link>
        </div>
      </section>
    </main>
  );
}
