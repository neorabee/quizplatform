"use client";

import { useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import gsap from "gsap";
import { motion } from "motion/react";
import { ArrowLeft, History as HistoryIcon, Sparkles } from "lucide-react";
import { SOCKET_EVENTS, type PodiumEntry } from "@quizblast/shared";
import { fireConfettiBurst, fireConfettiCannons } from "@/lib/fx";
import { useReducedMotionPreference } from "@/lib/motion";
import { getSocketClient } from "@/lib/socket";
import { sound } from "@/lib/sound";
import { useRoomStore } from "@/lib/store";
import { cn } from "@/lib/cn";
import { Avatar } from "@/components/game/Avatar";
import { LottieSlot } from "@/components/fx/LottieSlot";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

const ORDER_DEFAULT = [2, 1, 3];

const PLACE_STYLES: Record<
  1 | 2 | 3,
  { column: string; height: string; medal: "medal-1" | "medal-2" | "medal-3"; avatarSize: number }
> = {
  1: {
    column: "bg-sun text-ink",
    height: "h-60 md:h-72 xl:h-80",
    medal: "medal-1",
    avatarSize: 88,
  },
  2: {
    column: "bg-sky text-ink",
    height: "h-44 md:h-52 xl:h-64",
    medal: "medal-2",
    avatarSize: 70,
  },
  3: {
    column: "bg-tangerine text-ink",
    height: "h-32 md:h-40 xl:h-48",
    medal: "medal-3",
    avatarSize: 62,
  },
};

export function HostPodiumScreen() {
  const reduced = useReducedMotionPreference();
  const ended = useRoomStore((s) => s.ended);
  const phase = useRoomStore((s) => s.phase);

  const podium = useMemo<PodiumEntry[]>(() => ended?.podium ?? [], [ended]);
  const rest = useMemo(() => (ended?.leaderboard ?? []).slice(3), [ended]);
  const podiumKey = podium.map((entry) => `${entry.place}:${entry.playerId}`).join("|");

  const rootRef = useRef<HTMLDivElement | null>(null);
  const columnRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const avatarRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const winnerNameRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (!ended || podium.length === 0) return;

    sound.play("reveal-drumroll", 0.8);
    const order = [3, 2, 1].filter((place) => podium.some((entry) => entry.place === place));

    const ctx = gsap.context(() => {
      if (reduced) {
        for (const place of order) {
          const col = columnRefs.current[place];
          const av = avatarRefs.current[place];
          if (col) gsap.fromTo(col, { opacity: 0 }, { opacity: 1, duration: 0.2 });
          if (av) gsap.fromTo(av, { opacity: 0 }, { opacity: 1, duration: 0.2 });
        }
        return;
      }

      const columns = order
        .map((place) => columnRefs.current[place])
        .filter((el): el is HTMLDivElement => Boolean(el));
      const avatars = order
        .map((place) => avatarRefs.current[place])
        .filter((el): el is HTMLDivElement => Boolean(el));
      if (columns.length > 0) {
        gsap.set(columns, { y: 280, opacity: 0 });
      }
      if (avatars.length > 0) {
        gsap.set(avatars, { y: -170, opacity: 0, scale: 0.75 });
      }

      const tl = gsap.timeline({ defaults: { ease: "back.out(1.7)" } });
      order.forEach((place, step) => {
        const at = step * 0.55;
        const col = columnRefs.current[place];
        const av = avatarRefs.current[place];
        if (col) {
          tl.to(col, { y: 0, opacity: 1, duration: 0.55 }, at);
        }
        if (av) {
          tl.to(av, { y: 0, opacity: 1, scale: 1, duration: 0.45, ease: "bounce.out" }, at + 0.08);
        }
        if (place === 1 && winnerNameRef.current) {
          tl.fromTo(
            winnerNameRef.current,
            { scale: 0.65, rotate: -5 },
            { scale: 1, rotate: 0, duration: 0.5, ease: "back.out(2)" },
            at + 0.35,
          );
        }
      });
    }, rootRef);

    const fanfareDelay = reduced ? 180 : Math.max(700, (order.length - 1) * 550 + 350);
    const fanfareTimer = setTimeout(() => {
      sound.play("fanfare", 0.85);
    }, fanfareDelay);
    const cannonTimer = setTimeout(() => {
      if (!reduced) fireConfettiCannons();
    }, fanfareDelay + 120);
    const burstTimer = setTimeout(() => {
      if (!reduced) fireConfettiBurst({ x: 0.5, y: 0.45 });
    }, fanfareDelay + 420);

    return () => {
      clearTimeout(fanfareTimer);
      clearTimeout(cannonTimer);
      clearTimeout(burstTimer);
      ctx.revert();
    };
  }, [ended, podiumKey, reduced, podium]);

  if (!ended) {
    return null;
  }

  const byPlace = new Map(podium.map((entry) => [entry.place, entry]));
  const renderOrder = ORDER_DEFAULT.filter((place) => byPlace.has(place));
  const ordered = renderOrder.length > 0 ? renderOrder : podium.map((entry) => entry.place);
  const isEnded = phase === "ENDED";

  return (
    <main
      ref={rootRef}
      className="relative min-h-dvh overflow-hidden bg-sun px-4 py-5 text-ink sm:px-6 md:px-8 md:py-7 xl:px-12"
    >
      {!reduced ? (
        <>
          <div className="pointer-events-none absolute top-3 left-2 hidden opacity-90 md:block">
            <LottieSlot name="confetti-cannon" size={120} />
          </div>
          <div className="pointer-events-none absolute top-3 right-2 hidden opacity-90 md:block">
            <LottieSlot name="confetti-cannon" size={120} />
          </div>
        </>
      ) : null}

      <div className="relative z-10 mx-auto max-w-6xl">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/host/library">
            <Button variant="paper" size="sm">
              <ArrowLeft className="h-4 w-4" strokeWidth={2.75} />
              Vault
            </Button>
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <Badge tone="hot-pink" tilt={-2}>
              Final Podium
            </Badge>
            {isEnded ? (
              <Badge tone="ink" tilt={2}>
                Room Closed
              </Badge>
            ) : null}
          </div>
        </header>

        <section className="mt-3 text-center">
          <h1 className="font-display text-4xl leading-none tracking-tight md:text-6xl">
            {podium[0] ? `${podium[0].name} takes the crown!` : "That's a wrap!"}
          </h1>
          <p className="mt-1.5 font-mono text-xs font-bold tracking-[0.2em] uppercase opacity-70">
            {ended.stats.totalPlayers} {ended.stats.totalPlayers === 1 ? "player" : "players"} ·{" "}
            {ended.stats.totalQuestions} questions · {Math.round(ended.stats.averageAccuracy * 100)}
            % accuracy
          </p>
        </section>

        <section
          className="mt-5 flex items-end justify-center gap-3 sm:gap-5 md:mt-7 md:gap-7"
          aria-label="Top three podium"
        >
          {ordered.map((place) => {
            const entry = byPlace.get(place);
            if (!entry) return null;
            const style = PLACE_STYLES[place as 1 | 2 | 3] ?? PLACE_STYLES[1];
            return (
              <div
                key={place}
                className="flex min-w-0 flex-1 flex-col items-center justify-end sm:flex-none sm:w-48 md:w-56"
              >
                <div
                  ref={(el) => {
                    avatarRefs.current[place] = el;
                  }}
                  className="relative z-10 -mb-4"
                >
                  <Avatar
                    seed={entry.avatarSeed}
                    name={entry.name}
                    size={style.avatarSize}
                    selected={place === 1}
                    wiggle={place === 1 && !reduced}
                  />
                </div>

                <div
                  ref={(el) => {
                    columnRefs.current[place] = el;
                  }}
                  className={cn(
                    "relative w-full rounded-t-2xl border-4 border-b-0 border-ink px-2 pt-6 pb-4 text-center sm:px-3",
                    style.column,
                    style.height,
                  )}
                  style={{ boxShadow: "6px 6px 0px var(--ink)" }}
                >
                  <div className="flex items-center justify-center gap-1.5">
                    <LottieSlot name={style.medal} size={42} label={`${place} place medal`} />
                    <span className="font-display text-3xl leading-none md:text-4xl">#{place}</span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-center">
                    {place === 1 ? (
                      <span
                        ref={winnerNameRef}
                        className={cn(
                          "inline-block max-w-full truncate font-display text-2xl leading-tight md:text-3xl",
                          !reduced && "animate-text-shine",
                        )}
                      >
                        {entry.name}
                      </span>
                    ) : (
                      <span className="max-w-full truncate font-display text-xl leading-tight md:text-2xl">
                        {entry.name}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 font-mono text-lg font-bold md:text-2xl">{entry.score} pts</p>
                </div>
              </div>
            );
          })}
        </section>

        {rest.length > 0 ? (
          <section
            className="mt-8 rounded-3xl border-4 border-ink bg-paper p-4 text-ink md:p-5"
            style={{ boxShadow: "7px 7px 0px var(--ink)" }}
          >
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5" strokeWidth={2.75} />
              <h2 className="font-display text-xl tracking-wide uppercase">The rest of the pack</h2>
            </div>
            <ul className="mt-3 grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-4">
              {rest.map((player, idx) => (
                <motion.li
                  key={player.id}
                  initial={reduced ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{
                    type: "spring",
                    stiffness: 380,
                    damping: 24,
                    delay: Math.min(idx * 0.04, 0.45),
                  }}
                  className="flex items-center gap-2 rounded-xl border-[3px] border-ink bg-sun/60 p-2"
                >
                  <span className="flex h-7 w-10 shrink-0 items-center justify-center rounded-lg border-2 border-ink bg-ink font-mono text-xs font-bold text-paper">
                    #{player.rank}
                  </span>
                  <Avatar
                    seed={player.avatarSeed}
                    name={player.name}
                    size={36}
                    connected={player.connected}
                  />
                  <span className="min-w-0 flex-1 truncate font-display text-sm">
                    {player.name}
                  </span>
                  <span className="shrink-0 font-mono text-xs font-bold">{player.score}</span>
                </motion.li>
              ))}
            </ul>
          </section>
        ) : null}

        <footer className="mt-7 flex flex-wrap items-center justify-end gap-3 pb-2">
          {isEnded ? (
            <div className="flex flex-wrap items-center justify-end gap-3">
              <Link href="/history">
                <Button variant="paper" size="lg">
                  <HistoryIcon className="h-5 w-5" strokeWidth={2.75} />
                  View History
                </Button>
              </Link>
              <Link href="/host/library">
                <Button variant="primary" size="lg">
                  <ArrowLeft className="h-5 w-5" strokeWidth={2.75} />
                  Back to Vault
                </Button>
              </Link>
            </div>
          ) : (
            <Button
              variant="primary"
              size="lg"
              onClick={() => {
                sound.play("whoosh", 0.5);
                getSocketClient().emit(SOCKET_EVENTS.HOST_NEXT);
              }}
            >
              Wrap It Up
            </Button>
          )}
        </footer>
      </div>
    </main>
  );
}
