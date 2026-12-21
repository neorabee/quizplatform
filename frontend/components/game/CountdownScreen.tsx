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
import { Bolt, Sparkle } from "@/components/fx/Doodles";
import { Badge } from "@/components/ui/Badge";
import { PausedOverlay } from "./PausedOverlay";

const NUMBER_STYLES: Record<
  number,
  {
    glow: string;
    color: string;
    drone: string;
    caption: string;
  }
> = {
  3: {
    glow: "rgba(255, 77, 157, 0.45)",
    color: "#ff86c8",
    drone: "#ff4d9d",
    caption: "Eyes up — here comes the question!",
  },
  2: {
    glow: "rgba(56, 189, 248, 0.45)",
    color: "#7dd3fc",
    drone: "#38bdf8",
    caption: "Thumbs loose. No blinking.",
  },
  1: {
    glow: "rgba(251, 191, 36, 0.45)",
    color: "#fde047",
    drone: "#fbbf24",
    caption: "One more breath…",
  },
  0: {
    glow: "rgba(52, 211, 153, 0.45)",
    color: "#bef264",
    drone: "#34d399",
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
      className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-5 py-8 text-center text-white"
    >
      {/* Ambient colour wash per countdown number */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 transition-opacity duration-500"
        style={{
          background: `radial-gradient(circle at 50% 44%, ${styleMeta.glow} 0%, transparent 58%)`,
        }}
      />

      <span role="status" aria-live="assertive" className="sr-only">
        {displayKey === 0 ? "Go!" : `Countdown ${displayKey}`}
      </span>

      <Badge tone="sun" tilt={-2}>
        Question {countdown.questionIndex + 1} of {countdown.totalQuestions}
      </Badge>
      {variant === "host" && quizTitle ? (
        <p className="mt-3 font-display text-base font-bold text-amber-50/85">{quizTitle}</p>
      ) : null}

      <div className="relative mt-1 flex items-center justify-center">
        <Sparkle
          className="absolute -top-4 -left-16 h-8 w-8 rotate-12 text-[#fde047] sm:-left-24 sm:h-11 sm:w-11"
          color={styleMeta.drone}
        />
        <Sparkle
          className="absolute -right-14 bottom-4 h-6 w-6 -rotate-12 text-[#7dd3fc] sm:-right-24 sm:h-9 sm:w-9"
          color="#7dd3fc"
        />
        <Bolt
          className="absolute -bottom-2 -left-10 h-10 w-7 rotate-[-18deg] sm:-left-20 sm:h-14 sm:w-10"
          color={styleMeta.drone}
        />
        <div
          ref={numberRef}
          aria-hidden="true"
          className={cn(
            "font-display leading-[0.85] font-extrabold tracking-tight select-none",
            displayKey === 0
              ? "text-[7rem] sm:text-[10rem] md:text-[12rem]"
              : "text-[10rem] sm:text-[14rem] md:text-[16rem]",
          )}
          style={{
            color: styleMeta.color,
            WebkitTextStroke: "5px #fff4dc",
            filter: `drop-shadow(8px 10px 0 rgba(10, 4, 22, 0.45)) drop-shadow(0 0 44px ${styleMeta.glow})`,
          }}
        >
          {displayKey === 0 ? "GO!" : displayKey}
        </div>
      </div>

      <div className="paper-card relative mt-8 inline-block rotate-[-1.2deg] px-5 py-2.5 font-display text-base font-extrabold sm:text-lg">
        <span className="tape -top-3 left-1/2 -ml-8 !w-16 !bg-[#f9a8d4]/80" aria-hidden="true" />
        {styleMeta.caption}
      </div>

      {variant === "host" ? (
        <div className="mt-5">
          <LottieSlot name="rocket" size={92} />
        </div>
      ) : (
        <p className="mt-5 max-w-xs font-display text-base font-bold text-[#fff4dc]/75">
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
