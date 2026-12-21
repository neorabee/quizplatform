"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { SOCKET_EVENTS } from "@quizblast/shared";
import { useCountdownRemaining } from "@/lib/clock";
import { useReducedMotionPreference } from "@/lib/motion";
import { getSocketClient } from "@/lib/socket";
import { sound } from "@/lib/sound";
import { useRoomStore } from "@/lib/store";
import { cn } from "@/lib/cn";
import { LottieSlot } from "@/components/fx/LottieSlot";
import { Badge } from "@/components/ui/Badge";
import { PausedOverlay } from "./PausedOverlay";

const NUMBER_STYLES: Record<number, { bg: string; text: string; accent: string; caption: string }> =
  {
    3: {
      bg: "bg-hot-pink",
      text: "text-paper",
      accent: "bg-paper text-hot-pink",
      caption: "Eyes up — here comes the question!",
    },
    2: {
      bg: "bg-sky",
      text: "text-ink",
      accent: "bg-ink text-sky",
      caption: "Thumbs loose. No blinking.",
    },
    1: {
      bg: "bg-sun",
      text: "text-ink",
      accent: "bg-hot-pink text-paper",
      caption: "One more breath…",
    },
    0: {
      bg: "bg-lime",
      text: "text-ink",
      accent: "bg-ink text-lime",
      caption: "GO! Lock it in!",
    },
  };

export function CountdownScreen({
  variant,
  offsetMs,
}: {
  variant: "host" | "player";
  offsetMs: number;
}) {
  const reduced = useReducedMotionPreference();
  const countdown = useRoomStore((s) => s.countdown);
  const paused = useRoomStore((s) => s.paused);
  const remainingMsWhenPaused = useRoomStore((s) => s.remainingMsWhenPaused);
  const quizTitle = useRoomStore((s) => s.quizTitle);

  const remaining = useCountdownRemaining(countdown?.endsAt, offsetMs, paused);
  const effectiveRemaining =
    paused && typeof remainingMsWhenPaused === "number" ? remainingMsWhenPaused : remaining;

  const secondsLeft = Math.max(0, Math.ceil(effectiveRemaining / 1000));
  const displayKey = secondsLeft >= 3 ? 3 : Math.max(0, secondsLeft);
  const styleMeta = NUMBER_STYLES[displayKey] ?? NUMBER_STYLES[3]!;

  const numberRef = useRef<HTMLDivElement | null>(null);
  const lastSoundRef = useRef<number | null>(null);

  const key = `${countdown?.questionIndex ?? 0}-${displayKey}`;

  useEffect(() => {
    if (!countdown) return;

    if (lastSoundRef.current !== displayKey) {
      lastSoundRef.current = displayKey;
      if (displayKey === 0) {
        sound.play("countdown-go");
      } else {
        sound.play("countdown-tick", 0.6);
      }
    }

    const el = numberRef.current;
    if (!el) return;

    const tl = gsap.timeline();
    if (reduced) {
      tl.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.14, ease: "easeOut" });
    } else {
      tl.fromTo(
        el,
        { scale: 3.1, rotation: displayKey % 2 === 0 ? 14 : -14, opacity: 0 },
        { scale: 1, rotation: 0, opacity: 1, duration: 0.42, ease: "back.out(2.4)" },
      )
        .to(el, { scale: 1.13, duration: 0.16, ease: "power1.out" })
        .to(el, { scale: 1, duration: 0.2, ease: "power1.inOut" });
    }

    return () => {
      tl.kill();
    };
  }, [key, reduced]);

  if (!countdown) {
    return null;
  }

  return (
    <main
      data-countdown-screen
      data-remaining-ms={Math.round(effectiveRemaining)}
      data-countdown-number={displayKey}
      className={cn(
        "relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-5 py-8 text-center transition-colors",
        !reduced && "duration-200",
        styleMeta.bg,
        styleMeta.text,
      )}
    >
      <span role="status" aria-live="assertive" className="sr-only">
        {displayKey === 0 ? "Go!" : `Countdown ${displayKey}`}
      </span>

      <Badge tone="paper" tilt={-2}>
        Question {countdown.questionIndex + 1} of {countdown.totalQuestions}
      </Badge>
      {variant === "host" && quizTitle ? (
        <p className="mt-2 font-mono text-xs font-bold tracking-[0.25em] uppercase opacity-80">
          {quizTitle}
        </p>
      ) : null}

      <div
        ref={numberRef}
        aria-hidden="true"
        className={cn(
          "mt-2 font-display leading-none tracking-tight select-none",
          displayKey === 0
            ? "text-[7.5rem] sm:text-[10rem] md:text-[13rem]"
            : "text-[10rem] sm:text-[14rem] md:text-[17rem]",
        )}
      >
        {displayKey === 0 ? "GO!" : displayKey}
      </div>

      <div
        className={cn(
          "mt-1 inline-block rounded-full border-[3px] border-ink px-4 py-1.5 font-display text-base tracking-wide uppercase sm:text-lg",
          styleMeta.accent,
        )}
        style={{ boxShadow: "4px 4px 0px var(--ink)" }}
      >
        {styleMeta.caption}
      </div>

      {variant === "host" ? (
        <div className="mt-5">
          <LottieSlot name="rocket" size={92} />
        </div>
      ) : (
        <p className="mt-5 max-w-xs text-sm font-extrabold opacity-80">
          Keep your thumb ready — answer buttons pop up in a blink.
        </p>
      )}

      {paused ? (
        <PausedOverlay
          remainingMs={effectiveRemaining}
          onResume={
            variant === "host" ? () => getSocketClient().emit(SOCKET_EVENTS.HOST_RESUME) : undefined
          }
        />
      ) : null}
    </main>
  );
}
