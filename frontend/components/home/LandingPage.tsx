"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight } from "lucide-react";
import { checkRoomCode } from "@/lib/api";
import { sound } from "@/lib/sound";
import { useReducedMotionPreference } from "@/lib/motion";
import { PinInput } from "@/components/ui/PinInput";
import { SoundToggle } from "@/components/ui/SoundToggle";
import { UserMenu } from "@/components/auth/UserMenu";
import { Button } from "@/components/ui/Button";

const NAV_LINK_CLASS =
  "inline-flex min-h-11 items-center rounded-[8px] px-1 font-display text-base font-extrabold text-[#f3e9d6]/75 transition-colors hover:text-[#fffaf0] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#df4433]";

export function LandingPage() {
  const router = useRouter();
  const reduced = useReducedMotionPreference();
  const [pin, setPin] = useState("");
  const [hasError, setHasError] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState(0);
  const [checking, setChecking] = useState(false);
  const attemptLockRef = useRef(false);

  const triggerError = (message: string) => {
    sound.play("wrong", 0.55);
    setHasError(true);
    setErrorMessage(message);
    setErrorKey((k) => k + 1);
  };

  const attemptJoin = async (rawPin?: string) => {
    if (attemptLockRef.current || checking) return;
    const code = (rawPin ?? pin).replace(/\D/g, "");
    if (code.length !== 6) {
      triggerError("Six digits, champ. Punch in the whole code.");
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
    <main className="dojo-shell relative flex min-h-screen flex-col overflow-hidden px-5 pt-5 pb-12 text-[#f3e9d6] sm:px-7 md:px-10">
      <header className="relative z-10 mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-3 rounded-[8px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#df4433]"
        >
          <span aria-hidden="true" className="dojo-seal h-9 w-9 text-lg">
            Q
          </span>
          <span className="font-display text-2xl font-extrabold tracking-tight text-[#f3e9d6]">
            QuizMeUp
          </span>
        </Link>

        <nav
          aria-label="Quick links"
          className="flex flex-wrap items-center gap-x-4 gap-y-1 sm:gap-x-6"
        >
          <Link href="/browse" className={NAV_LINK_CLASS}>
            Browse rooms
          </Link>
          <Link href="/history" className={NAV_LINK_CLASS}>
            History
          </Link>
          <Link href="/host/library" className={NAV_LINK_CLASS}>
            Host Menu
          </Link>
          <SoundToggle inline />
          <UserMenu />
        </nav>
      </header>

      <section className="relative z-10 mx-auto grid w-full max-w-6xl flex-1 items-center gap-12 py-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(400px,470px)] lg:gap-20 lg:py-14">
        <div className="text-center lg:text-left">
          <div className="flex items-center justify-center gap-3 lg:justify-start">
            <span aria-hidden="true" className="h-px w-8 bg-[#c92f22]" />
            <p className="font-sans text-sm font-bold text-[#b6a78f]">Live multiplayer quiz</p>
          </div>

          <h1 className="mt-5 font-display text-[3.5rem] leading-[0.88] font-extrabold tracking-[-0.04em] text-[#f3e9d6] sm:text-7xl md:text-8xl lg:text-[6.5rem]">
            QuizMeUp
          </h1>
          <p className="mx-auto mt-6 max-w-xl font-sans text-base leading-relaxed font-semibold text-[#d8cbb5] sm:text-lg lg:mx-0">
            Build a quiz, open a lobby, and let every phone in the room play along. Six digits are
            all it takes to get in.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-7 gap-y-2 lg:justify-start">
            <Link href="/host/new" className="dojo-text-link">
              Build a quiz
            </Link>
            <Link href="/host/library" className="dojo-text-link">
              Open your Crate
            </Link>
          </div>

          <p className="mt-5 font-sans text-sm font-semibold text-[#9d8f7a]">
            No app. No downloads. Bring a screen and a room full of phones.
          </p>
        </div>

        <section className="dojo-panel p-5 sm:p-7" aria-labelledby="room-code-title">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2
                id="room-code-title"
                className="font-display text-2xl font-extrabold text-[#f3e9d6] sm:text-3xl"
              >
                Enter room code
              </h2>
              <p className="mt-1 font-sans text-sm font-semibold text-[#b6a78f]">
                Type or paste six digits. It checks as you go.
              </p>
            </div>
            <span aria-hidden="true" className="dojo-seal h-8 w-8 text-sm">
              Q
            </span>
          </div>

          <div className="mt-7">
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
          </div>

          <div className="mt-5 flex min-h-12 items-center justify-center" aria-live="polite">
            <AnimatePresence mode="wait" initial={false}>
              {errorMessage ? (
                <motion.p
                  key={`msg-${errorKey}`}
                  role="alert"
                  initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: reduced ? 0.12 : 0.18, ease: "easeOut" }}
                  className="w-full rounded-[10px] border border-[#c92f22]/60 bg-[#241310] px-4 py-2.5 text-center font-sans text-sm font-bold text-[#f0b4a8]"
                >
                  {errorMessage}
                </motion.p>
              ) : (
                <motion.p
                  key="hint"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: reduced ? 0.12 : 0.18 }}
                  className="font-sans text-sm font-semibold text-[#9d8f7a]"
                >
                  Waiting for a six-digit code.
                </motion.p>
              )}
            </AnimatePresence>
          </div>

          <Button
            variant="primary"
            size="xl"
            disabled={checking}
            onClick={() => void attemptJoin()}
            className="mt-2 min-h-18 w-full px-8 text-xl sm:text-2xl"
          >
            {checking ? "Checking the code…" : "Punch It In"}
            <ArrowRight className="h-6 w-6" strokeWidth={3.2} />
          </Button>

          <p className="mt-5 text-center font-sans text-sm font-semibold text-[#9d8f7a]">
            Players do not need an account to join.
          </p>
        </section>
      </section>
    </main>
  );
}
