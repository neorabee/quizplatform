"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { ArrowLeft, Users } from "lucide-react";
import {
  SOCKET_EVENTS,
  formatRoomCode,
  type LobbyUpdatePayload,
  type RoomRejoinAck,
  type RoomStateSnapshot,
} from "@quizblast/shared";
import { Avatar } from "@/components/game/Avatar";
import { LottieSlot } from "@/components/fx/LottieSlot";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { getHostToken } from "@/lib/owner";
import { emitWithAck, ensureSocketConnected, getSocketClient } from "@/lib/socket";

type Status = "connecting" | "ready" | "error";

export function HostRoomHandoff({ code }: { code: string }) {
  const [status, setStatus] = useState<Status>("connecting");
  const [snapshot, setSnapshot] = useState<RoomStateSnapshot | null>(null);
  const [lobby, setLobby] = useState<LobbyUpdatePayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const initRef = useRef(false);

  useEffect(() => {
    if (initRef.current) return;
    initRef.current = true;

    const hostToken = getHostToken(code);
    if (!hostToken) {
      setStatus("error");
      setError("No host key on this device. Head back to the vault and hit Host This again.");
      return;
    }

    const socket = getSocketClient();
    let cancelled = false;

    const onRoomState = (next: RoomStateSnapshot) => {
      if (cancelled) return;
      setSnapshot(next);
      setStatus("ready");
    };
    const onLobbyUpdate = (payload: LobbyUpdatePayload) => {
      if (cancelled) return;
      setLobby(payload);
    };

    socket.on(SOCKET_EVENTS.ROOM_STATE, onRoomState);
    socket.on(SOCKET_EVENTS.LOBBY_UPDATE, onLobbyUpdate);

    void (async () => {
      try {
        await ensureSocketConnected(socket);
        if (cancelled) return;
        const ack = await emitWithAck<RoomRejoinAck>(socket, SOCKET_EVENTS.ROOM_REJOIN, {
          code,
          hostToken,
        });
        if (cancelled) return;
        if (!ack.ok) {
          setStatus("error");
          setError(ack.error.message);
        }
      } catch (err) {
        if (cancelled) return;
        setStatus("error");
        setError(err instanceof Error ? err.message : "Couldn't connect to the room.");
      }
    })();

    return () => {
      cancelled = true;
      socket.off(SOCKET_EVENTS.ROOM_STATE, onRoomState);
      socket.off(SOCKET_EVENTS.LOBBY_UPDATE, onLobbyUpdate);
    };
  }, [code]);

  const players = lobby?.players ?? snapshot?.players ?? [];
  const quizTitle = snapshot?.quizTitle ?? "Your Quiz";

  if (status === "connecting") {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-violet px-6 text-paper">
        <LottieSlot name="loading-dots" size={80} />
        <h1 className="font-display text-3xl md:text-4xl">Opening your room…</h1>
        <p className="font-bold text-paper/85">Getting the projector warmed up.</p>
      </main>
    );
  }

  if (status === "error") {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-violet px-6 py-10 text-paper">
        <div
          className="w-full max-w-lg rounded-2xl border-4 border-ink bg-paper p-6 text-center text-ink"
          style={{ boxShadow: "8px 8px 0px var(--ink)" }}
        >
          <Badge tone="wrong" tilt={-2}>
            Room Hiccup
          </Badge>
          <h1 className="mt-3 font-display text-3xl">Couldn&apos;t open that room.</h1>
          <p className="mt-2 font-bold text-ink/80">{error}</p>
          <div className="mt-5 flex justify-center">
            <Link href="/host/library">
              <Button variant="sun" size="md">
                Back to the Vault
              </Button>
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="relative min-h-screen overflow-hidden bg-violet px-4 py-6 text-paper md:px-10 md:py-8">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/host/library">
            <Button variant="paper" size="sm">
              <ArrowLeft className="h-4 w-4" strokeWidth={2.75} />
              Vault
            </Button>
          </Link>
          <Badge tone="sun" tilt={2}>
            Host Room · Live
          </Badge>
        </div>

        <div className="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.9fr)]">
          <section>
            <p className="font-display text-base tracking-[0.2em] text-sun uppercase">
              {quizTitle}
            </p>
            <h1 className="mt-2 font-display text-4xl leading-none md:text-6xl">Room is open!</h1>
            <p className="mt-3 max-w-xl text-lg font-bold text-paper/85">
              Players slam this code into their phones. The lobby screen with QR code, settings, and
              the big Start button lands next — right now the room is live and collecting players.
            </p>

            <motion.div
              initial={{ opacity: 0, scale: 0.9, rotate: -2 }}
              animate={{ opacity: 1, scale: 1, rotate: 0 }}
              transition={{ type: "spring", stiffness: 380, damping: 22 }}
              className="mt-6 inline-block rounded-3xl border-4 border-ink bg-paper px-6 py-5 text-ink md:px-10 md:py-7"
              style={{ boxShadow: "8px 8px 0px var(--ink)" }}
            >
              <p className="font-display text-sm tracking-widest text-ink/70 uppercase">
                Room code
              </p>
              <p className="mt-1 font-mono text-5xl font-bold tracking-wider md:text-7xl">
                {formatRoomCode(snapshot?.code ?? code)}
              </p>
            </motion.div>
          </section>

          <section
            className="rounded-3xl border-4 border-ink bg-paper p-5 text-ink"
            style={{ boxShadow: "8px 8px 0px var(--ink)" }}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-display text-2xl">
                <Users className="h-6 w-6" strokeWidth={2.75} />
                In the room
              </h2>
              <Badge tone="lime" tilt={-1}>
                {players.length} {players.length === 1 ? "player" : "players"}
              </Badge>
            </div>

            {players.length === 0 ? (
              <div className="mt-6 flex flex-col items-center justify-center gap-3 rounded-2xl border-[3px] border-dashed border-ink/40 p-6 text-center">
                <LottieSlot name="waiting-lobby" size={72} />
                <p className="font-display text-xl">Waiting for the first player…</p>
                <p className="text-sm font-bold text-ink/70">
                  Share the code and watch them pop in here live.
                </p>
              </div>
            ) : (
              <ul className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {players.map((player) => (
                  <motion.li
                    key={player.id}
                    layout
                    initial={{ opacity: 0, scale: 0.7, rotate: -4 }}
                    animate={{ opacity: 1, scale: 1, rotate: 0 }}
                    transition={{ type: "spring", stiffness: 420, damping: 22 }}
                    className="flex items-center gap-2 rounded-xl border-[3px] border-ink bg-sun/70 p-2"
                  >
                    <Avatar
                      seed={player.avatarSeed}
                      name={player.name}
                      size={38}
                      connected={player.connected}
                    />
                    <span className="min-w-0 flex-1 truncate font-display text-base">
                      {player.name}
                    </span>
                  </motion.li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
