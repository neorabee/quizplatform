"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import NumberFlow from "@number-flow/react";
import { QRCodeSVG } from "qrcode.react";
import { ArrowLeft, Eye, Play, Settings2, Users } from "lucide-react";
import { SOCKET_EVENTS, formatRoomCode } from "@quizblast/shared";
import { useRoomStore } from "@/lib/store";
import { getSocketClient } from "@/lib/socket";
import { sound } from "@/lib/sound";
import { SPRING_BOUNCY, useReducedMotionPreference } from "@/lib/motion";
import { cn } from "@/lib/cn";
import { Avatar } from "@/components/game/Avatar";
import { LottieSlot } from "@/components/fx/LottieSlot";
import { FloatingShapes } from "@/components/fx/FloatingShapes";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

function hashString(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i++) {
    h = (h * 31 + input.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

function SettingToggle({
  label,
  description,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  const reduced = useReducedMotionPreference();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "flex w-full cursor-pointer items-center justify-between gap-4 rounded-xl border-[3px] border-ink bg-paper p-3 text-left transition-colors",
        "hover:bg-sun/60 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-60",
      )}
    >
      <span className="min-w-0">
        <span className="block font-display text-base tracking-wide">{label}</span>
        <span className="block text-xs font-bold text-ink/70">{description}</span>
      </span>
      <span
        className={cn(
          "relative flex h-8 w-14 shrink-0 items-center rounded-full border-[3px] border-ink transition-colors",
          checked ? "bg-lime" : "bg-sky/30",
        )}
      >
        <motion.span
          animate={{ x: checked ? 24 : 2 }}
          transition={reduced ? { duration: 0.12 } : SPRING_BOUNCY}
          className="block h-5 w-5 rounded-full border-[3px] border-ink bg-paper"
        />
      </span>
    </button>
  );
}

export function HostLobby({ code }: { code: string }) {
  const reduced = useReducedMotionPreference();
  const players = useRoomStore((s) => s.players);
  const settings = useRoomStore((s) => s.settings);
  const quizTitle = useRoomStore((s) => s.quizTitle);
  const connected = useRoomStore((s) => s.connected);
  const locked = useRoomStore((s) => s.locked);
  const spectatorCount = useRoomStore((s) => s.spectatorCount);

  const [origin, setOrigin] = useState("");
  const [starting, setStarting] = useState(false);
  const [passwordDraft, setPasswordDraft] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  // Lobby background music loop
  useEffect(() => {
    sound.loop("lobby-loop");
    return () => {
      sound.stopLoop("lobby-loop");
    };
  }, []);

  // Pop sound when a new player joins the lobby
  const prevIdsRef = useRef<Set<string> | null>(null);
  useEffect(() => {
    const prev = prevIdsRef.current;
    const next = new Set(players.map((p) => p.id));
    if (prev) {
      for (const player of players) {
        if (!prev.has(player.id)) {
          sound.play("join-pop");
          break;
        }
      }
    }
    prevIdsRef.current = next;
  }, [players]);

  const joinUrl = `${origin || "http://localhost:3000"}/join/${code}`;

  const handleStart = () => {
    if (starting || players.length === 0 || !connected) return;
    setStarting(true);
    sound.play("whoosh", 0.5);
    getSocketClient().emit(SOCKET_EVENTS.HOST_START);
    setTimeout(() => setStarting(false), 2500);
  };

  const updateSetting = (patch: {
    autoAdvance?: boolean;
    showLeaderboardEachRound?: boolean;
    isPublic?: boolean;
  }) => {
    if (!connected) return;
    sound.play("answer-lock", 0.4);
    getSocketClient().emit(SOCKET_EVENTS.HOST_SETTINGS, patch);
  };

  const handleSetPassword = () => {
    const nextPassword = passwordDraft.trim();
    if (!connected || nextPassword.length === 0) return;
    sound.play("answer-lock", 0.4);
    getSocketClient().emit(SOCKET_EVENTS.HOST_SETTINGS, { password: nextPassword });
    setPasswordDraft("");
  };

  const handleClearPassword = () => {
    if (!connected) return;
    sound.play("whoosh", 0.4);
    getSocketClient().emit(SOCKET_EVENTS.HOST_SETTINGS, { password: null });
  };

  return (
    <main className="relative min-h-screen overflow-hidden bg-violet px-4 py-5 text-paper sm:px-6 md:px-10 md:py-8">
      <FloatingShapes className="opacity-70" />

      <div className="relative z-10 mx-auto max-w-7xl">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/host/library">
            <Button variant="paper" size="sm">
              <ArrowLeft className="h-4 w-4" strokeWidth={2.75} />
              Vault
            </Button>
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <Badge tone="sun" tilt={2}>
              Host Lobby
            </Badge>
            {locked ? (
              <Badge tone="wrong" pill={false} tilt={1}>
                Room Locked
              </Badge>
            ) : null}
            {settings?.isPublic ? (
              <Badge tone="sky" pill={false} tilt={1}>
                Public on /browse
              </Badge>
            ) : null}
            <Badge tone={connected ? "lime" : "wrong"} pill={false} tilt={-1}>
              <span
                className={cn(
                  "inline-block h-2.5 w-2.5 rounded-full border border-ink",
                  connected ? "bg-correct" : "bg-paper",
                )}
              />
              {connected ? "Connected" : "Reconnecting…"}
            </Badge>
          </div>
        </header>

        <div className="mt-5">
          <p className="font-mono text-xs font-bold tracking-[0.25em] text-sun uppercase">
            Now hosting
          </p>
          <h1 className="mt-1 font-display text-3xl leading-none break-words md:text-5xl">
            {quizTitle ?? "Your Quiz"}
          </h1>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)]">
          <div className="space-y-5">
            <section
              className="grid gap-5 rounded-3xl border-4 border-ink bg-paper p-5 text-ink sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center md:p-6"
              style={{ boxShadow: "8px 8px 0px var(--ink)" }}
            >
              <div className="min-w-0">
                <p className="font-display text-sm tracking-[0.2em] text-ink/65 uppercase">
                  Slam this code in
                </p>
                <motion.p
                  animate={reduced ? undefined : { scale: [1, 1.025, 1] }}
                  transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
                  className="mt-1 origin-left font-mono text-5xl font-bold tracking-wider sm:text-6xl md:text-7xl xl:text-8xl"
                >
                  {formatRoomCode(code)}
                </motion.p>
                {origin ? (
                  <p className="mt-3 truncate font-mono text-xs font-bold text-ink/65 sm:text-sm">
                    {joinUrl}
                  </p>
                ) : null}
                <p className="mt-2 text-sm font-bold text-ink/75">
                  {locked
                    ? "Room is locked — new players can't slam in until you unlock it."
                    : "Open the join link on any phone — no app needed."}
                </p>
              </div>

              <div
                className="flex flex-col items-center gap-2 justify-self-center rounded-2xl border-[3.5px] border-ink bg-white p-3"
                style={{ boxShadow: "5px 5px 0px var(--ink)" }}
              >
                {origin ? (
                  <QRCodeSVG
                    value={joinUrl}
                    size={148}
                    bgColor="#ffffff"
                    fgColor="#0F0A1E"
                    level="M"
                    aria-label={`QR code to join room ${code}`}
                  />
                ) : (
                  <div className="h-[148px] w-[148px] animate-pulse rounded-lg bg-ink/10" />
                )}
                <span className="font-display text-xs tracking-wider text-ink uppercase">
                  Scan to join
                </span>
              </div>
            </section>

            <section
              className="rounded-3xl border-4 border-ink bg-sky p-5 text-ink"
              style={{ boxShadow: "8px 8px 0px var(--ink)" }}
            >
              <div className="flex items-center gap-2">
                <Settings2 className="h-5 w-5" strokeWidth={2.75} />
                <h2 className="font-display text-xl tracking-wide uppercase">Room settings</h2>
              </div>
              <div className="mt-3 space-y-2.5">
                <SettingToggle
                  label="Auto-advance"
                  description="Move to the next screen on a timer after results and leaderboard."
                  checked={settings?.autoAdvance ?? false}
                  disabled={!connected}
                  onChange={(next) => updateSetting({ autoAdvance: next })}
                />
                <SettingToggle
                  label="Show leaderboard each round"
                  description="Give everyone a dramatic mid-game overtake moment."
                  checked={settings?.showLeaderboardEachRound ?? true}
                  disabled={!connected}
                  onChange={(next) => updateSetting({ showLeaderboardEachRound: next })}
                />
                <SettingToggle
                  label="Public room"
                  description="List this room on /browse so anyone can slam in."
                  checked={settings?.isPublic ?? false}
                  disabled={!connected}
                  onChange={(next) => updateSetting({ isPublic: next })}
                />
              </div>

              <div className="mt-3 rounded-xl border-[3px] border-ink bg-paper p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="host-room-password"
                    className="font-display text-sm tracking-wide uppercase"
                  >
                    Room password
                  </label>
                  <Badge tone={settings?.hasPassword ? "lime" : "paper"}>
                    {settings?.hasPassword ? "Password On" : "Open Door"}
                  </Badge>
                </div>
                {settings?.hasPassword ? (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold text-ink/70">
                      Players need the secret word — stored hashed, never plain text.
                    </p>
                    <Button
                      variant="paper"
                      size="sm"
                      onClick={handleClearPassword}
                      disabled={!connected}
                    >
                      Clear Password
                    </Button>
                  </div>
                ) : (
                  <div className="mt-2 flex flex-wrap items-stretch gap-2">
                    <input
                      id="host-room-password"
                      type="password"
                      value={passwordDraft}
                      onChange={(e) => setPasswordDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleSetPassword();
                      }}
                      maxLength={64}
                      autoComplete="new-password"
                      placeholder="Set a secret word…"
                      className="min-h-11 min-w-40 flex-1 rounded-xl border-[3px] border-ink bg-white px-3 py-2 text-base font-bold text-ink placeholder:text-ink/40 focus:outline-3 focus:outline-offset-2 focus:outline-violet"
                    />
                    <Button
                      variant="sun"
                      size="sm"
                      onClick={handleSetPassword}
                      disabled={!connected || passwordDraft.trim().length === 0}
                    >
                      Set Password
                    </Button>
                  </div>
                )}
              </div>
            </section>

            <motion.div
              animate={
                !reduced && players.length > 0 && connected ? { scale: [1, 1.02, 1] } : undefined
              }
              transition={{ duration: 1.9, repeat: Infinity, ease: "easeInOut" }}
            >
              <Button
                variant="sun"
                size="xl"
                onClick={handleStart}
                disabled={players.length === 0 || !connected || starting}
                className="min-h-20 w-full text-2xl md:text-3xl"
              >
                <Play className="h-7 w-7" strokeWidth={3} />
                {starting
                  ? "Booting the chaos…"
                  : players.length === 0
                    ? "Waiting for players…"
                    : "Start the Chaos"}
              </Button>
            </motion.div>
            <p className="text-center text-sm font-bold text-paper/80">
              {players.length === 0
                ? "Share that code — the room comes alive the second players slam in."
                : "Everyone's seated. Hit go whenever the room feels full enough!"}
            </p>
          </div>

          <section className="rounded-3xl border-4 border-ink bg-ink/40 p-4 md:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 font-display text-2xl">
                <Users className="h-6 w-6" strokeWidth={2.75} />
                In the lobby
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  aria-label={`${players.length} ${players.length === 1 ? "player" : "players"} in lobby`}
                  className="inline-flex items-center gap-1.5 rounded-full border-[3px] border-ink bg-sun px-3.5 py-1 font-mono text-lg font-bold text-ink"
                >
                  <NumberFlow value={players.length} />
                  <span className="font-sans text-xs font-extrabold tracking-wider uppercase">
                    players
                  </span>
                </span>
                <span
                  aria-label={`${spectatorCount} ${spectatorCount === 1 ? "spectator" : "spectators"} watching`}
                  className="inline-flex items-center gap-1.5 rounded-full border-[3px] border-ink bg-paper px-3 py-1 font-mono text-sm font-bold text-ink"
                >
                  <Eye className="h-4 w-4" strokeWidth={2.75} />
                  <NumberFlow value={spectatorCount} />
                  <span className="font-sans text-[10px] font-extrabold tracking-wider uppercase">
                    watching
                  </span>
                </span>
              </div>
            </div>

            {players.length === 0 ? (
              <div className="mt-5 flex flex-col items-center justify-center gap-3 rounded-2xl border-[3px] border-dashed border-paper/40 p-8 text-center">
                <LottieSlot name="waiting-lobby" size={100} />
                <p className="font-display text-2xl">Waiting for the first victim…</p>
                <p className="max-w-xs text-sm font-bold text-paper/75">
                  As players join, their stickers pop in right here with a satisfying pop.
                </p>
              </div>
            ) : (
              <ul
                aria-label="Lobby players"
                className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-3"
              >
                <AnimatePresence initial={false}>
                  {players.map((player) => {
                    const h = hashString(player.id);
                    const dx = (h % 140) - 70;
                    const dy = ((h >> 3) % 140) - 70;
                    const rot = ((h >> 5) % 30) - 15;
                    return (
                      <motion.li
                        key={player.id}
                        layout={!reduced}
                        initial={{
                          opacity: 0,
                          scale: 0.4,
                          x: reduced ? 0 : dx,
                          y: reduced ? 0 : dy,
                          rotate: reduced ? 0 : rot,
                        }}
                        animate={{ opacity: 1, scale: 1, x: 0, y: 0, rotate: 0 }}
                        exit={{ opacity: 0, scale: 0.6, y: -10 }}
                        transition={reduced ? { duration: 0.16 } : SPRING_BOUNCY}
                        className={cn(
                          "relative flex flex-col items-center gap-1.5 rounded-2xl border-[3px] border-ink bg-paper p-2.5 text-ink",
                          !player.connected && "opacity-60 grayscale",
                        )}
                        style={{ boxShadow: "4px 4px 0px var(--ink)" }}
                      >
                        <Avatar
                          seed={player.avatarSeed}
                          name={player.name}
                          size={58}
                          connected={player.connected}
                        />
                        <motion.span
                          className="w-full truncate text-center font-display text-sm leading-tight"
                          animate={reduced ? undefined : { y: [0, -2.5, 0] }}
                          transition={{
                            duration: 2.3 + (h % 5) * 0.25,
                            repeat: Infinity,
                            ease: "easeInOut",
                            delay: (h % 7) * 0.12,
                          }}
                        >
                          {player.name}
                        </motion.span>
                        {!player.connected ? (
                          <span className="absolute top-1 right-1 rounded-full border-2 border-ink bg-wrong px-1.5 py-0.5 font-mono text-[9px] font-bold text-paper">
                            OFFLINE
                          </span>
                        ) : null}
                      </motion.li>
                    );
                  })}
                </AnimatePresence>
              </ul>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
