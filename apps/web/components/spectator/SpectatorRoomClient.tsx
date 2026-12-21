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
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-ink px-6 text-center text-paper">
        <LottieSlot name="loading-dots" size={72} />
        <p className="font-display text-2xl">Snagging a front-row seat…</p>
      </main>
    );
  }

  if (session !== null && session.role === "player") {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-paper px-6 text-center">
        <LottieSlot name="loading-dots" size={72} />
        <p className="font-display text-3xl">Heading to the player screen…</p>
      </main>
    );
  }

  if (session === null) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-paper px-5 py-10 text-center">
        <div
          className="w-full max-w-md rounded-3xl border-4 border-ink bg-paper p-6"
          style={{ boxShadow: "8px 8px 0px var(--ink)" }}
        >
          <div className="flex justify-center">
            <LottieSlot name="waiting-lobby" size={84} />
          </div>
          <Badge tone="hot-pink" tilt={-2}>
            Spectator Couch
          </Badge>
          <h1 className="mt-3 font-display text-3xl">No front-row seat saved yet.</h1>
          <p className="mt-2 font-bold text-ink/75">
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
        <main className="flex min-h-screen flex-col items-center justify-center bg-paper px-5 py-10 text-center">
          <div
            className="w-full max-w-md rounded-3xl border-4 border-ink bg-paper p-6"
            style={{ boxShadow: "8px 8px 0px var(--ink)" }}
          >
            <div className="flex justify-center">
              <Badge tone="wrong" tilt={-2}>
                Reconnect Trouble
              </Badge>
            </div>
            <div className="mt-4 flex justify-center">
              <LottieSlot name="cross-wrong" size={68} />
            </div>
            <h1 className="mt-3 font-display text-3xl">Couldn&apos;t rejoin as a spectator.</h1>
            <p className="mt-2 font-bold text-ink/80">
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
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-ink px-6 text-center text-paper">
        <LottieSlot name="loading-dots" size={76} />
        <h1 className="font-display text-3xl">Tuning in to room {formatRoomCode(code)}…</h1>
        <p className="font-bold text-paper/85">Restoring your front-row seat.</p>
      </main>
    );
  }

  return (
    <>
      {phase === "LOBBY" ? (
        <SpectatorLobby
          code={code}
          quizTitle={quizTitle ?? "QuizBlast Live"}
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
      className="fixed inset-x-4 bottom-20 z-50 mx-auto flex max-w-sm items-center justify-center gap-2 rounded-2xl border-[3px] border-ink bg-wrong px-4 py-3 text-center text-sm font-extrabold text-paper"
      style={{ boxShadow: "5px 5px 0px var(--ink)" }}
    >
      <ShieldAlert className="h-5 w-5 shrink-0" strokeWidth={2.75} />
      Signal dipped — reconnecting your front-row seat…
    </motion.div>
  );
}
