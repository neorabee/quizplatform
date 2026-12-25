"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { ArrowLeft, Home, ShieldAlert } from "lucide-react";
import { formatRoomCode } from "@quizblast/shared";
import { useServerClock } from "@/lib/clock";
import { clearPlayerSession, getPlayerSession, type PlayerSession } from "@/lib/session";
import { sound } from "@/lib/sound";
import { useRoomStore } from "@/lib/store";
import { useRoomRejoin } from "@/lib/useRoomRejoin";
import { LottieSlot } from "@/components/fx/LottieSlot";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { PlayerGameScreens } from "./PlayerGameScreens";
import { PlayerLobby } from "./PlayerLobby";

export function PlayerRoomClient({ code }: { code: string }) {
  const router = useRouter();
  const [session, setSession] = useState<PlayerSession | null | "loading">("loading");

  useEffect(() => {
    setSession(getPlayerSession(code));
  }, [code]);

  useEffect(() => {
    if (session !== "loading" && session?.role === "spectator") {
      router.replace(`/spectate/${code}`);
    }
  }, [session, code, router]);

  const hasSession = session !== "loading" && session !== null && session.role === "player";
  const rejoin = useRoomRejoin({
    code,
    playerId: hasSession ? session.playerId : null,
    reconnectToken: hasSession ? session.reconnectToken : null,
    enabled: hasSession,
  });

  // Sync server clock on connect for synced countdowns (§7.3)
  const clock = useServerClock();

  const phase = useRoomStore((s) => s.phase);
  const connected = useRoomStore((s) => s.connected);
  const kicked = useRoomStore((s) => s.kicked);
  const players = useRoomStore((s) => s.players);
  const quizTitle = useRoomStore((s) => s.quizTitle);

  useEffect(() => {
    if (kicked) {
      sound.play("wrong", 0.65);
    }
  }, [kicked]);

  if (session === "loading") {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center text-[#ece4fb]">
        <LottieSlot name="loading-dots" size={72} />
        <p className="font-display text-3xl font-extrabold">Grabbing your seat…</p>
      </main>
    );
  }

  if (session !== null && session.role === "spectator") {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center text-[#ece4fb]">
        <LottieSlot name="loading-dots" size={72} />
        <p className="font-display text-3xl font-extrabold">Heading to the spectator couch…</p>
      </main>
    );
  }

  if (kicked) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center px-5 py-10 text-center text-[#ece4fb]">
        <motion.div
          initial={{ opacity: 0, scale: 0.9, rotate: -2 }}
          animate={{ opacity: 1, scale: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 420, damping: 22 }}
          className="paper-card w-full max-w-md rotate-[-1deg] p-6 text-center"
        >
          <Badge tone="wrong" tilt={-2}>
            Kicked
          </Badge>
          <div className="mt-4 flex justify-center">
            <LottieSlot name="cross-wrong" size={76} />
          </div>
          <h1 className="mt-3 font-display text-4xl leading-none font-extrabold text-[#e6dcfb]">
            You got yeeted!
          </h1>
          <p className="mt-2 font-sans font-bold text-[#e6dcfb]/80">
            The host booted you from the room. Shake it off - there&apos;s always the next quiz.
          </p>
          <div className="mt-6 flex justify-center">
            <Button
              variant="sun"
              size="md"
              onClick={() => {
                clearPlayerSession(code);
                router.push("/");
              }}
            >
              <Home className="h-5 w-5" strokeWidth={2.75} />
              Back Home
            </Button>
          </div>
        </motion.div>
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
          <h1 className="mt-3 font-display text-4xl font-extrabold">No seat saved yet.</h1>
          <p className="mt-2 font-sans font-bold text-[#ece4fb]/85">
            Pick a nickname and sticker for room{" "}
            <span className="font-mono">{formatRoomCode(code)}</span> and jump in.
          </p>
          <div className="mt-5 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link href={`/join/${code}`}>
              <Button variant="primary" size="md">
                <ArrowLeft className="h-5 w-5" strokeWidth={2.75} />
                Grab a Seat
              </Button>
            </Link>
            <Link href="/">
              <Button variant="paper" size="md">
                Back to PIN Pad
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
          <div className="paper-card w-full max-w-md rotate-[1deg] p-6 text-center">
            <Badge tone="wrong" tilt={-2}>
              Reconnect Trouble
            </Badge>
            <div className="mt-4 flex justify-center">
              <LottieSlot name="cross-wrong" size={68} />
            </div>
            <h1 className="mt-3 font-display text-4xl font-extrabold text-[#e6dcfb]">
              Couldn&apos;t rejoin the room.
            </h1>
            <p className="mt-2 font-sans font-bold text-[#e6dcfb]/80">
              {rejoin.error ?? "That room may have wrapped up or vanished."}
            </p>
            <div className="mt-5 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link href={`/join/${code}`}>
                <Button variant="primary" size="md">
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
        <h1 className="font-display text-4xl font-extrabold">Dropping you back in…</h1>
        <p className="font-sans font-bold text-[#ece4fb]/85">
          Restoring your seat in room <span className="font-mono">{formatRoomCode(code)}</span>
        </p>
      </main>
    );
  }

  if (phase === "LOBBY") {
    return (
      <>
        <PlayerLobby
          code={code}
          name={session.name}
          avatarSeed={session.avatarSeed}
          quizTitle={quizTitle ?? "QuizMeUp Live"}
          playersCount={players.length}
          connected={connected}
        />
        {!connected ? <ReconnectOverlay /> : null}
      </>
    );
  }

  return (
    <>
      <PlayerGameScreens offsetMs={clock.offsetMs} code={code} />
      {!connected ? <ReconnectOverlay /> : null}
    </>
  );
}

function ReconnectOverlay() {
  return (
    <motion.div
      role="status"
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      className="fixed inset-x-4 bottom-[calc(5rem_+_env(safe-area-inset-bottom,0px))] z-50 mx-auto flex max-w-sm items-center justify-center gap-2 rounded-[1.2rem_1.6rem_1.3rem_1.7rem/1.5rem_1.2rem_1.7rem_1.3rem] border-[2.5px] border-[#8b5cf6]/60 bg-[#26102a]/90 px-4 py-3 text-center font-display text-sm font-extrabold text-[#ffe1e8] shadow-[0_2px_0_rgba(3,2,8,0.5)]"
    >
      <ShieldAlert className="h-5 w-5 shrink-0" strokeWidth={2.75} />
      Connection dipped - reconnecting your seat…
    </motion.div>
  );
}
