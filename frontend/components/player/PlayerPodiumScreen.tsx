"use client";

import { useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import NumberFlow from "@number-flow/react";
import { motion } from "motion/react";
import { History as HistoryIcon, Home } from "lucide-react";
import type { PodiumEntry } from "@quizblast/shared";
import { fireConfettiBurst } from "@/lib/fx";
import { SPRING_BOUNCY, useReducedMotionPreference } from "@/lib/motion";
import { recordPlayedGame } from "@/lib/playedGames";
import { clearPlayerSession, getPlayerSession } from "@/lib/session";
import { sound } from "@/lib/sound";
import { useRoomStore } from "@/lib/store";
import { cn } from "@/lib/cn";
import { Avatar } from "@/components/game/Avatar";
import { LottieSlot } from "@/components/fx/LottieSlot";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

const PODIUM_TONES: Record<number, string> = {
  1: "border-[#2b1947] bg-[linear-gradient(120deg,#fde047_0%,#fbbf24_100%)] text-[#2b1947]",
  2: "border-[#2b1947] bg-[linear-gradient(120deg,#f1f5f9_0%,#cbd5e1_100%)] text-[#1e293b]",
  3: "border-[#2b1947] bg-[linear-gradient(120deg,#fdba74_0%,#fb923c_100%)] text-[#3d1a0d]",
};

export function PlayerPodiumScreen({ code }: { code: string }) {
  const router = useRouter();
  const reduced = useReducedMotionPreference();
  const ended = useRoomStore((s) => s.ended);
  const phase = useRoomStore((s) => s.phase);
  const you = useRoomStore((s) => s.you);
  const playerId = useRoomStore((s) => s.playerId);
  const quizTitle = useRoomStore((s) => s.quizTitle);
  const storeCode = useRoomStore((s) => s.code);

  const podium = useMemo<PodiumEntry[]>(() => ended?.podium ?? [], [ended]);
  const leaderboard = ended?.leaderboard ?? [];
  const myPodiumEntry = podium.find((entry) => entry.playerId === playerId);
  const myBoardEntry = leaderboard.find((entry) => entry.id === playerId);
  const myRank = myPodiumEntry?.place ?? myBoardEntry?.rank ?? you?.rank ?? 0;
  const myScore = myPodiumEntry?.score ?? myBoardEntry?.score ?? you?.score ?? 0;
  const myAvatarSeed = you?.avatarSeed ?? myBoardEntry?.avatarSeed ?? "fun-emoji:player";
  const myName = you?.name ?? myBoardEntry?.name ?? "You";
  const effectiveCode = storeCode ?? code;

  const isPodiumPhase = phase === "PODIUM";
  const recordedRef = useRef(false);

  useEffect(() => {
    if (!isPodiumPhase) return;
    sound.play("fanfare", 0.8);
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (myRank >= 1 && myRank <= 3 && !reduced) {
      timer = setTimeout(() => {
        fireConfettiBurst({ x: 0.5, y: 0.5 });
      }, 280);
    }
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [isPodiumPhase, myRank, reduced]);

  // Save this finished game to local "Games You Played" history (deduped by playerId)
  useEffect(() => {
    if (recordedRef.current) return;
    if (!ended || !playerId) return;
    if (phase !== "PODIUM" && phase !== "ENDED") return;
    recordedRef.current = true;
    const session = getPlayerSession(effectiveCode);
    const historyToken =
      session && session.playerId === playerId ? session.reconnectToken : undefined;
    recordPlayedGame({
      playerId,
      code: effectiveCode,
      name: myName,
      quizTitle: quizTitle ?? "QuizMeUp Live",
      placement: myRank > 0 ? myRank : 1,
      score: myScore,
      ...(historyToken ? { historyToken } : {}),
    });
  }, [ended, playerId, phase, effectiveCode, myName, quizTitle, myRank, myScore]);

  const heading =
    myRank === 1
      ? "You took the crown!"
      : myRank === 2 || myRank === 3
        ? `Podium finish - #${myRank}!`
        : myRank > 0
          ? `You finished #${myRank}`
          : "That's a wrap!";

  const sortedPodium = [...podium].sort((a, b) => a.place - b.place);

  return (
    <main
      className={cn(
        "relative min-h-dvh overflow-hidden px-4 py-6 text-[#fff7e8] sm:px-6",
        !reduced && "transition-colors duration-300",
      )}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 transition-opacity duration-500"
        style={{
          background: isPodiumPhase
            ? "radial-gradient(100% 80% at 50% 30%, rgba(253,224,71,0.22) 0%, transparent 65%)"
            : "radial-gradient(100% 80% at 50% 30%, rgba(139,92,246,0.18) 0%, transparent 65%)",
        }}
      />
      <div className="mx-auto flex max-w-md flex-col items-center text-center">
        <header className="flex w-full flex-wrap items-center justify-between gap-2">
          <Badge tone="hot-pink" tilt={-2}>
            Final Results
          </Badge>
          {quizTitle ? (
            <span className="font-display text-sm font-bold text-[#fff4dc]/80">{quizTitle}</span>
          ) : null}
        </header>

        <motion.div
          initial={reduced ? { opacity: 0 } : { scale: 0.55, rotate: -6, opacity: 0 }}
          animate={{ scale: 1, rotate: 0, opacity: 1 }}
          transition={reduced ? { duration: 0.15 } : SPRING_BOUNCY}
          className="mt-5"
        >
          <Avatar
            seed={myAvatarSeed}
            name={myName}
            size={92}
            selected={myRank >= 1 && myRank <= 3}
            wiggle={myRank >= 1 && myRank <= 3}
          />
        </motion.div>

        <h1
          className={cn(
            "mt-4 font-display text-4xl leading-none font-extrabold tracking-tight break-words sm:text-5xl",
            myRank === 1 ? "text-gradient" : "text-[#fff7e8]",
          )}
          style={
            myRank === 1
              ? { filter: "drop-shadow(4px 5px 0 #24143f)" }
              : { textShadow: "4px 5px 0 rgba(10, 4, 22, 0.45)" }
          }
        >
          {heading}
        </h1>
        <p className="mt-2 font-display text-lg font-extrabold text-[#fff4dc]/90">{myName}</p>

        <div className="paper-card mt-5 inline-flex rotate-[-1.2deg] flex-col items-center px-7 py-3">
          <span className="font-mono text-4xl font-bold tracking-tight text-[#24143f] sm:text-5xl">
            <NumberFlow value={myScore} />
          </span>
          <span className="font-display text-base font-extrabold text-[#24143f]/75">
            final points
          </span>
          {myPodiumEntry ? (
            <span className="mt-0.5 font-mono text-xs font-bold text-[#24143f]/70">
              {myPodiumEntry.correctCount} / {myPodiumEntry.totalQuestions} correct
            </span>
          ) : null}
        </div>

        {sortedPodium.length > 0 ? (
          <section className="mt-6 w-full space-y-2.5" aria-label="Top three players">
            {sortedPodium.map((entry, idx) => {
              const isMe = entry.playerId === playerId;
              return (
                <motion.div
                  key={entry.playerId}
                  initial={reduced ? { opacity: 0 } : { opacity: 0, y: 18, scale: 0.94 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{
                    type: "spring",
                    stiffness: 400,
                    damping: 24,
                    delay: reduced ? 0 : 0.08 + idx * 0.1,
                  }}
                  className={cn(
                    "flex items-center gap-3 rounded-[1.4rem_1.8rem_1.5rem_1.9rem/1.7rem_1.3rem_1.9rem_1.5rem] border-[2.5px] p-3 text-left shadow-[0_5px_0_rgba(10,4,22,0.4)]",
                    entry.place === 2 && "-rotate-1",
                    entry.place === 3 && "rotate-1",
                    PODIUM_TONES[entry.place] ?? "border-[#2b1947] bg-[#fff4dc] text-[#2b1947]",
                    isMe && "outline-3 outline-offset-2 outline-[#ff4d9d]",
                  )}
                >
                  <LottieSlot
                    name={entry.place === 1 ? "medal-1" : entry.place === 2 ? "medal-2" : "medal-3"}
                    size={42}
                    label={`${entry.place} place`}
                  />
                  <Avatar seed={entry.avatarSeed} name={entry.name} size={44} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-xl leading-none font-extrabold">
                      {entry.name}
                    </p>
                    <p className="mt-1 font-mono text-xs font-bold opacity-80">
                      #{entry.place} · {entry.score} pts
                    </p>
                  </div>
                  {isMe ? <Badge tone="hot-pink">YOU</Badge> : null}
                </motion.div>
              );
            })}
          </section>
        ) : null}

        <footer className="mt-7 flex w-full flex-col items-center gap-3">
          {isPodiumPhase ? (
            <div className="flex items-center gap-2 font-display text-sm font-bold text-[#fff4dc]/85">
              <LottieSlot name="loading-dots" size={30} />
              Waiting for the host to wrap up…
            </div>
          ) : null}
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link href="/history" onClick={() => clearPlayerSession(effectiveCode)}>
              <Button variant="paper" size="lg">
                <HistoryIcon className="h-5 w-5" strokeWidth={2.75} />
                View History
              </Button>
            </Link>
            <Button
              variant="primary"
              size="lg"
              onClick={() => {
                clearPlayerSession(effectiveCode);
                router.push("/");
              }}
            >
              <Home className="h-5 w-5" strokeWidth={2.75} />
              Back Home
            </Button>
          </div>
        </footer>
      </div>
    </main>
  );
}
