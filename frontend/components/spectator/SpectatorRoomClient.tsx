"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { ArrowLeft, Eye, Home, ShieldAlert } from "lucide-react";
import { formatRoomCode } from "@quizblast/shared";
import { useServerClock } from "@/lib/clock";
import { getPlayerSession, type PlayerSession } from "@/lib/session";
import { useRoomStore } from "@/lib/store";
import { useRoomRejoin } from "@/lib/useRoomRejoin";
import { CountdownScreen } from "@/components/game/CountdownScreen";
import { LottieSlot } from "@/components/fx/LottieSlot";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { SpectatorLeaderboardScreen } from "./SpectatorLeaderboardScreen";
import { SpectatorLobby } from "./SpectatorLobby";
import { SpectatorPodiumScreen } from "./SpectatorPodiumScreen";
import { SpectatorQuestionScreen } from "./SpectatorQuestionScreen";
import { SpectatorResultScreen } from "./SpectatorResultScreen";

export function SpectatorRoomClient({ code }: { code: string }) {
  const router = useRouter();
  const [session, setSession] = useState<PlayerSession | null | "loading">("loading");

  useEffect(() => {
    setSession(getPlayerSession(code));
  }, [code]);

  useEffect(() => {
    if (session !== "loading" && session?.role === "player") {
      router.replace(`/play/${code}`);
    }
  }, [session, code, router]);

  const hasSession = session !== "loading" && session !== null && session.role === "spectator";
  const rejoin = useRoomRejoin({
    code,
    playerId: hasSession ? session.playerId : null,
    reconnectToken: hasSession ? session.reconnectToken : null,
    enabled: hasSession,
  });

  const clock = useServerClock();

  const phase = useRoomStore((s) => s.phase);
  const connected = useRoomStore((s) => s.connected);
  const players = useRoomStore((s) => s.players);
  const spectatorCount = useRoomStore((s) => s.spectatorCount);
  const quizTitle = useRoomStore((s) => s.quizTitle);

  if (session === "loading") {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center text-[#ece4fb]">
        <LottieSlot name="loading-dots" size={72} />
        <p className="font-display text-3xl font-extrabold">Snagging a front-row seat…</p>
      </main>
    );
  }

  if (session !== null && session.role === "player") {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center text-[#ece4fb]">
        <LottieSlot name="loading-dots" size={72} />
        <p className="font-display text-3xl font-extrabold">Heading to the player screen…</p>
      </main>
    );
  }

  if (session === null) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center px-5 py-10 text-center text-[#ece4fb]">
        <div className="doodle-panel w-full max-w-md p-6 text-center">
          <div className="flex justify-center">
            <LottieSlot name="waiting-lobby" size={84} />
          </div>
          <div className="mt-2">
            <Badge tone="hot-pink" tilt={-2}>
              Spectator Couch
            </Badge>
          </div>
          <h1 className="mt-3 font-display text-4xl font-extrabold">
            No front-row seat saved yet.
          </h1>
          <p className="mt-2 font-sans font-bold text-[#ece4fb]/85">
            Join room <span className="font-mono">{formatRoomCode(code)}</span> as a spectator to
            watch the live questions, answer bars, and leaderboard.
          </p>
          <div className="mt-5 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link href={`/join/${code}`}>
              <Button variant="primary" size="md">
                <Eye className="h-5 w-5" strokeWidth={2.75} />
                Grab a Couch Seat
              </Button>
            </Link>
            <Link href="/">
              <Button variant="paper" size="md">
                <Home className="h-5 w-5" strokeWidth={2.75} />
                Home
              </Button>
            </Link>
          </div>
        </div>
      </main>
    );
  }

  if (phase === null) {
    if (rejoin.status === "error") {
      return (
        <main className="flex min-h-screen flex-col items-center justify-center px-5 py-10 text-center text-[#ece4fb]">
          <div className="paper-card w-full max-w-md -rotate-1 p-6 text-center">
            <div className="flex justify-center">
              <Badge tone="wrong" tilt={-2}>
                Reconnect Trouble
              </Badge>
            </div>
            <div className="mt-4 flex justify-center">
              <LottieSlot name="cross-wrong" size={68} />
            </div>
            <h1 className="mt-3 font-display text-4xl font-extrabold text-[#e6dcfb]">
              Couldn&apos;t rejoin as a spectator.
            </h1>
            <p className="mt-2 font-sans font-bold text-[#e6dcfb]/80">
              {rejoin.error ?? "That room may have wrapped up or vanished."}
            </p>
            <div className="mt-5 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link href={`/join/${code}`}>
                <Button variant="primary" size="md">
                  <ArrowLeft className="h-5 w-5" strokeWidth={2.75} />
                  Rejoin Fresh
                </Button>
              </Link>
              <Link href="/">
                <Button variant="paper" size="md">
                  Home
                </Button>
              </Link>
            </div>
          </div>
        </main>
      );
    }

    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center text-[#ece4fb]">
        <LottieSlot name="loading-dots" size={76} />
        <h1 className="font-display text-3xl font-extrabold">
          Tuning in to room {formatRoomCode(code)}…
        </h1>
        <p className="font-sans font-bold text-[#ece4fb]/85">Restoring your front-row seat.</p>
      </main>
    );
  }

  return (
    <>
      {phase === "LOBBY" ? (
        <SpectatorLobby
          code={code}
          quizTitle={quizTitle ?? "QuizMeUp Live"}
          playersCount={players.length}
          spectatorCount={spectatorCount}
          connected={connected}
        />
      ) : phase === "COUNTDOWN" ? (
        <CountdownScreen variant="player" offsetMs={clock.offsetMs} />
      ) : phase === "QUESTION_ACTIVE" ? (
        <SpectatorQuestionScreen offsetMs={clock.offsetMs} />
      ) : phase === "QUESTION_RESULT" ? (
        <SpectatorResultScreen />
      ) : phase === "LEADERBOARD" ? (
        <SpectatorLeaderboardScreen />
      ) : (
        <SpectatorPodiumScreen />
      )}
      {!connected ? <SpectatorReconnectOverlay /> : null}
    </>
  );
}

function SpectatorReconnectOverlay() {
  return (
    <motion.div
      role="status"
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      className="fixed inset-x-4 bottom-[calc(5rem_+_env(safe-area-inset-bottom,0px))] z-50 mx-auto flex max-w-sm items-center justify-center gap-2 rounded-[1.2rem_1.6rem_1.3rem_1.7rem/1.5rem_1.2rem_1.7rem_1.3rem] border-[2.5px] border-[#8b5cf6]/60 bg-[#26102a]/90 px-4 py-3 text-center font-display text-sm font-extrabold text-[#ffe1e8] shadow-[0_2px_0_rgba(3,2,8,0.5)]"
    >
      <ShieldAlert className="h-5 w-5 shrink-0" strokeWidth={2.75} />
      Signal dipped - reconnecting your front-row seat…
    </motion.div>
  );
}
