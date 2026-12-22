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
    column:
      "border-[#2b1947] bg-[radial-gradient(80%_70%_at_20%_0%,rgba(255,255,255,0.45)_0%,transparent_55%),linear-gradient(165deg,#fde047_0%,#fbbf24_58%,#fb923c_100%)] text-[#2b1947]",
    height: "h-60 md:h-72 xl:h-80",
    medal: "medal-1",
    avatarSize: 88,
  },
  2: {
    column:
      "border-[#2b1947] bg-[radial-gradient(80%_70%_at_20%_0%,rgba(255,255,255,0.55)_0%,transparent_55%),linear-gradient(165deg,#f1f5f9_0%,#cbd5e1_100%)] text-[#1e293b]",
    height: "h-44 md:h-52 xl:h-64",
    medal: "medal-2",
    avatarSize: 70,
  },
  3: {
    column:
      "border-[#2b1947] bg-[radial-gradient(80%_70%_at_20%_0%,rgba(255,255,255,0.4)_0%,transparent_55%),linear-gradient(165deg,#fdba74_0%,#fb923c_100%)] text-[#3d1a0d]",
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
  const restShown = rest.slice(0, 60);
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
  const onlyOne = ordered.length === 1;

  return (
    <main
      ref={rootRef}
      className="relative min-h-dvh overflow-hidden px-4 py-5 text-[#fff7e8] sm:px-6 md:px-8 md:py-7 xl:px-12"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            "radial-gradient(90% 70% at 50% 32%, rgba(253,224,71,0.2) 0%, transparent 66%)",
        }}
      />
      {!reduced ? (
        <>
          <div className="pointer-events-none absolute top-3 left-2 hidden -rotate-6 opacity-70 md:block">
            <LottieSlot name="confetti-cannon" size={82} />
          </div>
          <div className="pointer-events-none absolute top-3 right-2 hidden rotate-6 opacity-70 md:block">
            <LottieSlot name="confetti-cannon" size={82} />
          </div>
        </>
      ) : null}

      <div className="relative z-10 mx-auto max-w-6xl">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/host/library">
            <Button variant="paper" size="sm">
              <ArrowLeft className="h-4 w-4" strokeWidth={2.75} />
              Crate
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

        <section className="mt-4 text-center">
          <h1
            className="text-gradient font-display text-4xl leading-none font-extrabold tracking-tight break-words md:text-6xl"
            style={{ filter: "drop-shadow(4px 5px 0 #24143f)" }}
          >
            {podium[0] ? `${podium[0].name} takes the crown!` : "That's a wrap!"}
          </h1>
          <p className="mt-2 font-display text-base font-bold text-[#fff4dc]/90">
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
                    "relative w-full rounded-t-[1.6rem_2rem_0.4rem_0.4rem] border-[2.5px] border-b-0 px-2 pt-6 pb-4 text-center shadow-[0_-3px_0_rgba(255,255,255,0.35)_inset,6px_8px_0_rgba(10,4,22,0.35)] sm:px-3",
                    style.column,
                    onlyOne && place === 1 ? "h-52 md:h-60 xl:h-64" : style.height,
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-2.5 top-2.5 bottom-0 rounded-t-[1.1rem_1.4rem_0.3rem_0.3rem] border-2 border-solid border-[#2b1947]/20"
                  />
                  <div className="relative flex items-center justify-center gap-1.5">
                    <LottieSlot name={style.medal} size={42} label={`${place} place medal`} />
                    <span className="font-display text-3xl leading-none md:text-4xl">#{place}</span>
                  </div>
                  <div className="relative mt-1.5 flex items-center justify-center">
                    {place === 1 ? (
                      <span
                        ref={winnerNameRef}
                        className="inline-block max-w-full truncate font-display text-2xl leading-tight font-extrabold text-[#2b1947] drop-shadow-[0_2px_0_rgba(255,255,255,0.4)] md:text-3xl"
                      >
                        {entry.name}
                      </span>
                    ) : (
                      <span className="max-w-full truncate font-display text-xl leading-tight md:text-2xl">
                        {entry.name}
                      </span>
                    )}
                  </div>
                  <p className="relative mt-1 font-mono text-lg font-bold md:text-2xl">
                    {entry.score} pts
                  </p>
                </div>
              </div>
            );
          })}
        </section>

        {rest.length > 0 ? (
          <section className="relative mt-8 rounded-[2rem_2.5rem_2.1rem_2.7rem/2.4rem_2rem_2.7rem_2.2rem] border-[2.5px] border-[#fff4dc]/65 bg-[#1a1238]/78 p-4 text-[#fff7e8] shadow-[0_6px_0_rgba(10,4,22,0.36)] backdrop-blur-md md:p-5">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 -rotate-3 items-center justify-center rounded-[0.7rem_0.95rem_0.65rem_1rem/0.9rem_0.65rem_1rem_0.75rem] border-2 border-[#2b1947] bg-[#fde047] text-[#2b1947] shadow-[2px_2px_0_rgba(10,4,22,0.35)]">
                <Sparkles className="h-5 w-5" strokeWidth={2.8} />
              </span>
              <h2 className="font-display text-2xl font-extrabold">The rest of the pack</h2>
            </div>
            <ul className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
              {restShown.map((player, idx) => (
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
                  className="flex items-center gap-2 rounded-[1.1rem_1.4rem_1.15rem_1.5rem/1.35rem_1.05rem_1.5rem_1.2rem] border-2 border-[#fff4dc]/45 bg-[#241a4e]/75 p-2 text-[#fff7e8] shadow-[0_3px_0_rgba(10,4,22,0.28)]"
                >
                  <span className="flex h-8 w-10 shrink-0 -rotate-2 items-center justify-center rounded-[0.6rem_0.8rem_0.55rem_0.85rem/0.75rem_0.55rem_0.85rem_0.65rem] border-2 border-[#2b1947] bg-[#fde047] font-mono text-xs font-bold text-[#2b1947]">
                    #{player.rank}
                  </span>
                  <Avatar
                    seed={player.avatarSeed}
                    name={player.name}
                    size={36}
                    connected={player.connected}
                  />
                  <span className="min-w-0 flex-1 truncate font-display text-base font-extrabold">
                    {player.name}
                  </span>
                  <span className="shrink-0 font-mono text-xs font-bold text-[#fde047]">
                    {player.score}
                  </span>
                </motion.li>
              ))}
            </ul>
            {ended.stats.totalPlayers > podium.length + restShown.length ? (
              <p className="mt-3 text-center font-display text-sm font-bold text-[#fff4dc]/75">
                Showing the top {podium.length + restShown.length} of {ended.stats.totalPlayers}{" "}
                players.
              </p>
            ) : null}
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
                  Back to Crate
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
