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
import { UserMenu } from "@/components/auth/UserMenu";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { FloatingShapes } from "@/components/fx/FloatingShapes";
import { Sparkle, Squiggle } from "@/components/fx/Doodles";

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
    <main className="relative flex min-h-screen flex-col overflow-hidden px-4 pt-5 pb-24 sm:px-6 sm:pb-5 md:px-10">
      <FloatingShapes className="hidden lg:block" />

      {flashKey > 0 ? (
        <motion.div
          key={`flash-${flashKey}`}
          aria-hidden="true"
          initial={{ opacity: 0.45 }}
          animate={{ opacity: 0 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
          style={{
            background:
              "radial-gradient(circle at 50% 45%, rgba(251,113,133,0.32) 0%, rgba(251,113,133,0.06) 55%, transparent 80%)",
          }}
          className="pointer-events-none fixed inset-0 z-30"
        />
      ) : null}

      <header className="relative z-10 mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Badge tone="sun" tilt={-3}>
            <Sparkle className="h-4 w-4" color="#ff4d9d" />
            Live Party Quiz
          </Badge>
        </div>

        <nav aria-label="Quick links" className="flex flex-wrap items-center gap-1 sm:gap-2">
          <Link
            href="/browse"
            className="group relative inline-flex min-h-11 items-center gap-1.5 px-2.5 font-display text-base font-extrabold text-[#fff4dc] transition-transform hover:-rotate-2 hover:text-[#7dd3fc]"
          >
            <Compass className="h-4 w-4 text-[#7dd3fc]" strokeWidth={2.9} />
            Browse Rooms
            <Squiggle
              className="absolute -bottom-0.5 left-2 h-2 w-[calc(100%-1rem)] opacity-70 transition-opacity group-hover:opacity-100"
              color="#38bdf8"
            />
          </Link>
          <Link
            href="/history"
            className="group relative inline-flex min-h-11 items-center gap-1.5 px-2.5 font-display text-base font-extrabold text-[#fff4dc] transition-transform hover:rotate-1 hover:text-[#ff9ccb]"
          >
            <HistoryIcon className="h-4 w-4 text-[#ff9ccb]" strokeWidth={2.9} />
            History
            <Squiggle
              className="absolute -bottom-0.5 left-2 h-2 w-[calc(100%-1rem)] opacity-70 transition-opacity group-hover:opacity-100"
              color="#ff8fc4"
            />
          </Link>
          <Link
            href="/host/library"
            className="group relative ml-1 inline-flex min-h-11 items-center gap-2 rounded-[1rem_1.4rem_0.95rem_1.45rem/1.3rem_0.95rem_1.45rem_1.05rem] border-2 border-[#fff4dc] bg-[#24143f]/80 px-3.5 font-display text-base font-extrabold text-[#fff4dc] shadow-[3px_4px_0_rgba(10,4,22,0.42)] transition-transform hover:-translate-y-0.5 hover:-rotate-1 hover:bg-[#33205a]"
          >
            <Rocket className="h-4 w-4 text-[#fde047]" strokeWidth={2.9} />
            Hosting? Open the Vault
          </Link>
          <UserMenu className="ml-0.5" />
        </nav>
      </header>

      <section className="relative z-10 mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center py-8 text-center md:py-10">
        <div className="relative">
          <Sparkle
            className="doodle-float absolute -top-6 -right-7 h-10 w-10 rotate-12 sm:-right-14 sm:h-14 sm:w-14"
            color="#fde047"
          />
          <Sparkle
            className="doodle-float absolute -bottom-2 -left-7 h-7 w-7 -rotate-12 sm:-left-12 sm:h-9 sm:w-9"
            color="#7dd3fc"
          />
          <motion.h1
            variants={STAGGER_PARENT}
            initial="hidden"
            animate="show"
            className="font-display text-7xl leading-[0.85] font-extrabold tracking-tight sm:text-8xl md:text-[7.5rem]"
          >
            {HEADLINE_WORDS.map((word, idx) => (
              <motion.span
                key={word}
                variants={{
                  hidden: {
                    opacity: 0,
                    y: reduced ? 0 : 26,
                    rotate: reduced ? 0 : idx === 0 ? -6 : 5,
                  },
                  show: { opacity: 1, y: 0, rotate: idx === 0 ? -2.5 : 2 },
                }}
                transition={reduced ? { duration: 0.16 } : SPRING_BOUNCY}
                className={
                  idx === 0
                    ? "mr-3 inline-block pb-2 text-[#fff4dc] sm:mr-5"
                    : "text-gradient inline-block pb-2 sm:-ml-1"
                }
                style={
                  idx === 0
                    ? {
                        textShadow: "5px 6px 0 #2b1947, 0 0 54px rgba(255, 77, 157, 0.45)",
                      }
                    : {
                        filter:
                          "drop-shadow(5px 6px 0 #2b1947) drop-shadow(0 0 44px rgba(253, 224, 71, 0.3))",
                      }
                }
              >
                {word}
              </motion.span>
            ))}
          </motion.h1>
        </div>

        <motion.div
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: 16, rotate: 2, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, rotate: -1.2, scale: 1 }}
          transition={reduced ? { duration: 0.16 } : SPRING_BOUNCY}
          className="relative mt-5 inline-block rounded-[1.8rem_2.4rem_2rem_2.6rem/2.2rem_1.8rem_2.5rem_2rem] border-[2.5px] border-[#fff4dc] bg-[linear-gradient(135deg,#0e7490_0%,#0891b2_45%,#2563eb_100%)] px-6 py-2.5 font-display text-xl font-extrabold text-[#fff7e8] shadow-[0_7px_0_rgba(10,4,22,0.4)] sm:text-2xl md:text-[1.7rem]"
        >
          <span
            aria-hidden="true"
            className="absolute -bottom-3 left-8 h-6 w-6 rotate-45 rounded-br-md border-r-[2.5px] border-b-[2.5px] border-[#fff4dc] bg-[#1b6fa8]"
          />
          Got a code? Slam it in.
        </motion.div>
        <p className="mt-6 max-w-xl font-sans text-base font-bold text-[#fff4dc]/85 md:text-lg">
          No app. No signup. Just six digits between you and the leaderboard.
        </p>

        <motion.div
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={reduced ? { duration: 0.16 } : SPRING_BOUNCY}
          className="relative mt-9 flex w-full flex-col items-center"
        >
          <div className="mb-5 flex flex-col items-center gap-1">
            <p className="font-display text-2xl font-extrabold text-[#fff4dc] drop-shadow-[0_3px_0_rgba(10,4,22,0.45)] md:text-3xl">
              Enter Room PIN
            </p>
            <Squiggle className="h-2.5 w-40" color="#fde047" />
          </div>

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

          <div className="mt-6 flex min-h-12 w-full items-center justify-center px-2">
            {errorMessage ? (
              <motion.p
                key={`msg-${errorKey}`}
                role="alert"
                initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.92, y: -4 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={SPRING_BOUNCY}
                className="rounded-[1.2rem_1.6rem_1.15rem_1.65rem/1.5rem_1.1rem_1.65rem_1.25rem] border-[2.5px] border-[#2b1947] bg-[#fda4af] px-4 py-2 font-display text-base font-extrabold text-[#3d0a1c] shadow-[4px_5px_0_rgba(10,4,22,0.42)] md:text-lg"
              >
                {errorMessage}
              </motion.p>
            ) : (
              <div className="paper-card relative flex rotate-[-1.2deg] items-center gap-2 px-4 py-2 font-display text-sm font-extrabold sm:text-base">
                <span
                  aria-hidden="true"
                  className="tape -top-3 left-4 !h-4 !w-12 !bg-[#7dd3fc]/80"
                />
                <span className="text-[1.35rem] leading-none">✏️</span>
                Tip: type or paste all 6 digits — it fires automatically.
              </div>
            )}
          </div>

          <div className="relative mt-5 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
            <Button
              variant="primary"
              size="xl"
              disabled={checking}
              onClick={() => void attemptJoin()}
              className="min-h-18 w-full px-10 text-2xl sm:w-auto sm:min-w-72"
            >
              {checking ? "Checking the code…" : "Slam It In"}
              <ArrowRight className="h-6 w-6" strokeWidth={3.2} />
            </Button>
          </div>
        </motion.div>

        <div className="relative z-10 mt-8 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 font-display text-base font-bold text-[#fff4dc]/85">
          <span className="text-[#fff4dc]/70">Running the show instead?</span>
          <Link
            href="/host/new"
            className="group relative inline-flex min-h-11 items-center gap-1 text-[#fff4dc] transition-transform hover:-rotate-2 hover:text-[#fde047]"
          >
            Forge a quiz
            <Squiggle className="absolute -bottom-0.5 left-0 h-2 w-full" color="#ff8fc4" />
          </Link>
          <span aria-hidden="true" className="text-[#fff4dc]/40">
            ✦
          </span>
          <Link
            href="/host/library"
            className="group relative inline-flex min-h-11 items-center gap-1 text-[#fff4dc] transition-transform hover:rotate-1 hover:text-[#7dd3fc]"
          >
            Open your vault
            <Squiggle className="absolute -bottom-0.5 left-0 h-2 w-full" color="#38bdf8" />
          </Link>
        </div>
      </section>
    </main>
  );
}
