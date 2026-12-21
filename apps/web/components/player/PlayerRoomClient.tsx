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
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-paper px-6 text-center">
        <LottieSlot name="loading-dots" size={72} />
        <p className="font-display text-2xl">Grabbing your seat…</p>
      </main>
    );
  }

  if (session !== null && session.role === "spectator") {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-paper px-6 text-center">
        <LottieSlot name="loading-dots" size={72} />
        <p className="font-display text-3xl">Heading to the spectator couch…</p>
      </main>
    );
  }

  if (kicked) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-wrong px-5 py-10 text-center text-paper">
        <motion.div
          initial={{ opacity: 0, scale: 0.9, rotate: -2 }}
          animate={{ opacity: 1, scale: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 420, damping: 22 }}
          className="w-full max-w-md rounded-3xl border-4 border-ink bg-paper p-6 text-ink"
          style={{ boxShadow: "8px 8px 0px var(--ink)" }}
        >
          <Badge tone="wrong" tilt={-2}>
            Kicked
          </Badge>
          <div className="mt-4 flex justify-center">
            <LottieSlot name="cross-wrong" size={76} />
          </div>
          <h1 className="mt-3 font-display text-4xl leading-none">You got yeeted!</h1>
          <p className="mt-2 font-bold text-ink/80">
            The host booted you from the room. Shake it off — there&apos;s always the next quiz.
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
      <main className="flex min-h-screen flex-col items-center justify-center bg-paper px-5 py-10 text-center">
        <div
          className="w-full max-w-md rounded-3xl border-4 border-ink bg-paper p-6"
          style={{ boxShadow: "8px 8px 0px var(--ink)" }}
        >
          <div className="flex justify-center">
            <LottieSlot name="waiting-lobby" size={84} />
          </div>
          <h1 className="mt-3 font-display text-3xl">No seat saved yet.</h1>
          <p className="mt-2 font-bold text-ink/75">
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
        <main className="flex min-h-screen flex-col items-center justify-center bg-paper px-5 py-10 text-center">
          <div
            className="w-full max-w-md rounded-3xl border-4 border-ink bg-paper p-6"
            style={{ boxShadow: "8px 8px 0px var(--ink)" }}
          >
            <Badge tone="wrong" tilt={-2}>
              Reconnect Trouble
            </Badge>
            <div className="mt-4 flex justify-center">
              <LottieSlot name="cross-wrong" size={68} />
            </div>
            <h1 className="mt-3 font-display text-3xl">Couldn&apos;t rejoin the room.</h1>
            <p className="mt-2 font-bold text-ink/80">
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
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-violet px-6 text-center text-paper">
        <LottieSlot name="loading-dots" size={76} />
        <h1 className="font-display text-3xl">Dropping you back in…</h1>
        <p className="font-bold text-paper/85">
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
          quizTitle={quizTitle ?? "QuizBlast Live"}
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
      className="fixed inset-x-4 bottom-20 z-50 mx-auto flex max-w-sm items-center justify-center gap-2 rounded-2xl border-[3px] border-ink bg-wrong px-4 py-3 text-center text-sm font-extrabold text-paper"
      style={{ boxShadow: "5px 5px 0px var(--ink)" }}
    >
      <ShieldAlert className="h-5 w-5 shrink-0" strokeWidth={2.75} />
      Connection dipped — reconnecting your seat…
    </motion.div>
  );
}
