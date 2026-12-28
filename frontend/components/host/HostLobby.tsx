"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import NumberFlow from "@number-flow/react";
import { QRCodeSVG } from "qrcode.react";
import { ArrowLeft, Eye, Play, Settings2, Users } from "lucide-react";
import { SOCKET_EVENTS, formatRoomCode } from "@quizblast/shared";
import { useRoomStore } from "@/lib/store";
import { getPublicWebUrl } from "@/lib/config";
import { getSocketClient } from "@/lib/socket";
import { sound } from "@/lib/sound";
import { SPRING_BOUNCY, useReducedMotionPreference } from "@/lib/motion";
import { cn } from "@/lib/cn";
import { Avatar } from "@/components/game/Avatar";
import { LottieSlot } from "@/components/fx/LottieSlot";
import { Sparkle, Squiggle } from "@/components/fx/Doodles";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

function hashString(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i++) {
    h = (h * 31 + input.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

const NAME_TILTS = ["-rotate-2", "rotate-1", "-rotate-1", "rotate-2", "-rotate-1", "rotate-1"];
const MAX_LOBBY_CARDS = 60;

function isLoopbackOrigin(origin: string): boolean {
  try {
    const host = new URL(origin).hostname.toLowerCase();
    return host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]";
  } catch {
    return false;
  }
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
        "flex w-full cursor-pointer items-center justify-between gap-4 rounded-2xl px-2 py-3 text-left transition-colors",
        "hover:bg-[#ece4fb]/[0.07] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#e6dcfb] disabled:cursor-not-allowed disabled:opacity-60",
      )}
    >
      <span className="min-w-0">
        <span className="block font-display text-lg leading-tight font-extrabold text-[#ece4fb] md:text-xl">
          {label}
        </span>
        <span className="mt-1 block max-w-md font-sans text-sm font-semibold text-[#ece4fb]/75">
          {description}
        </span>
      </span>
      <span
        className={cn(
          "relative flex h-9 w-16 shrink-0 items-center border-[2.5px] transition-colors",
          "rounded-[0.9rem_1.15rem_0.85rem_1.2rem/1.1rem_0.85rem_1.2rem_0.95rem]",
          checked
            ? "border-[#8b5cf6]/60 bg-[#1b1238]/90 shadow-[0_2px_0_rgba(3,2,8,0.5)]"
            : "border-[#b9a3f0]/60 bg-[#1a1238] shadow-[inset_0_2px_5px_rgba(8,3,20,0.5)]",
        )}
      >
        <motion.span
          animate={{ x: checked ? 33 : 3 }}
          transition={reduced ? { duration: 0.12 } : SPRING_BOUNCY}
          className={cn(
            "block h-6 w-6 rotate-3 border-2 border-[#8b5cf6]/60 bg-[#26102a]/90 shadow-[0_2px_0_rgba(3,2,8,0.5)]",
            "rounded-[0.5rem_0.65rem_0.45rem_0.7rem/0.65rem_0.45rem_0.7rem_0.5rem]",
          )}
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
  const trackedTotalPlayers = useRoomStore((s) => s.totalPlayers);
  const playerCount = trackedTotalPlayers || players.length;
  const shownPlayers = players.slice(0, MAX_LOBBY_CARDS);

  const [origin, setOrigin] = useState("");
  const [starting, setStarting] = useState(false);
  const [passwordDraft, setPasswordDraft] = useState("");

  useEffect(() => {
    let active = true;
    const configured = getPublicWebUrl();
    if (configured) {
      setOrigin(configured);
      return;
    }

    const pageOrigin = window.location.origin;
    if (!isLoopbackOrigin(pageOrigin)) {
      setOrigin(pageOrigin);
      return;
    }

    // Host page opened on localhost - ask the web server for the machine's LAN
    // address so the QR code and join link are reachable from phones.
    void fetch("/api/lan-origins", { cache: "no-store" })
      .then(async (res) => (res.ok ? ((await res.json()) as { origins?: unknown }) : null))
      .then((data) => {
        if (!active) return;
        const list = Array.isArray(data?.origins) ? data.origins : [];
        const candidate = list.find(
          (item): item is string => typeof item === "string" && item.length > 0,
        );
        setOrigin(candidate ?? pageOrigin);
      })
      .catch(() => {
        if (active) setOrigin(pageOrigin);
      });

    return () => {
      active = false;
    };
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
    if (starting || playerCount === 0 || !connected) return;
    setStarting(true);
    sound.play("whoosh", 0.5);
    getSocketClient().emit(SOCKET_EVENTS.HOST_START);
    setTimeout(() => setStarting(false), 2500);
  };

  const updateSetting = (patch: {
    autoAdvance?: boolean;
    showLeaderboardEachRound?: boolean;
    isPublic?: boolean;
    shuffleOptions?: boolean;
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
    <main className="relative min-h-screen px-4 pt-5 pb-28 text-[#ece4fb] sm:px-6 md:px-10 md:pt-8 md:pb-28">
      <div className="relative z-10 mx-auto max-w-7xl">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/host/library">
            <Button variant="paper" size="sm">
              <ArrowLeft className="h-4 w-4" strokeWidth={2.75} />
              Crate
            </Button>
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <Badge tone="sun" tilt={2}>
              Host Lobby
            </Badge>
            {locked ? (
              <Badge tone="wrong" tilt={1}>
                Room Locked
              </Badge>
            ) : null}
            {settings?.isPublic ? (
              <Badge tone="sky" tilt={1}>
                Public on /browse
              </Badge>
            ) : null}
            <Badge tone={connected ? "lime" : "wrong"} tilt={-1}>
              <span
                className={cn(
                  "inline-block h-2.5 w-2.5 rounded-full border-2 border-[#8b5cf6]/60",
                  connected ? "bg-[#101a33]/90" : "bg-[#26102a]/90",
                )}
              />
              {connected ? "Connected" : "Reconnecting…"}
            </Badge>
          </div>
        </header>

        <div className="mt-6">
          <p className="flex items-center gap-1.5 font-display text-base font-extrabold text-[#a78bfa]">
            <Sparkle className="h-5 w-5" color="#a78bfa" />
            Now hosting
          </p>
          <h1
            className="mt-1 font-display text-4xl leading-[0.95] font-extrabold break-words text-[#ece4fb] md:text-6xl"
            style={{ textShadow: "4px 5px 0 rgba(10, 4, 22, 0.42)" }}
          >
            {quizTitle ?? "Your Quiz"}
          </h1>
        </div>

        <div className="mt-7 grid gap-7 lg:grid-cols-[minmax(0,1.06fr)_minmax(0,0.94fr)]">
          <div className="space-y-6">
            <section className="relative grid gap-5 overflow-hidden rounded-[2.2rem_2.8rem_2.3rem_2.9rem/2.6rem_2.1rem_2.9rem_2.4rem] border-[2.5px] border-[#b9a3f0] bg-[#1b1238]/90 p-5 text-[#ece4fb] shadow-[0_2px_0_rgba(3,2,8,0.5)] sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center md:p-7">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-2 rounded-[1.8rem_2.4rem_1.9rem_2.5rem/2.2rem_1.7rem_2.5rem_2rem] border-2 border-solid border-[#b9a3f0]/25"
              />
              <span aria-hidden="true" className="tape -top-1 left-8 !w-20 !bg-[#1b1238]/90" />
              <Sparkle
                className="absolute top-4 right-5 h-7 w-7 rotate-12 opacity-80"
                color="#a78bfa"
              />

              <div className="relative min-w-0">
                <p className="font-display text-lg font-extrabold text-[#ece4fb]/95 md:text-xl">
                  Punch this code in
                </p>
                <motion.p
                  animate={reduced ? undefined : { scale: [1, 1.02, 1] }}
                  transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
                  className="mt-1 origin-left font-mono text-5xl font-bold tracking-wider whitespace-nowrap text-[#ece4fb] sm:text-6xl xl:text-7xl"
                  style={{
                    textShadow: "4px 5px 0 rgba(64, 12, 96, 0.6)",
                  }}
                >
                  {formatRoomCode(code)}
                </motion.p>
                {origin ? (
                  <p className="mt-3 truncate font-mono text-xs font-bold text-[#ece4fb]/80 sm:text-sm">
                    {joinUrl}
                  </p>
                ) : null}
                <Squiggle className="mt-2 h-2 w-44 opacity-80" color="#a78bfa" />
                <p className="mt-2 max-w-md font-sans text-sm font-bold text-[#ece4fb]/90 md:text-base">
                  {locked
                    ? "Room is locked - new players can't punch in until you unlock it."
                    : "Open the join link on any phone - no app needed."}
                </p>
              </div>

              <div className="qr-plate relative flex rotate-2 flex-col items-center gap-2 justify-self-center p-3 pt-4">
                <span
                  aria-hidden="true"
                  className="tape -top-2 left-1/2 -ml-7 !w-14 !bg-[#26102a]/90"
                />
                {origin ? (
                  <QRCodeSVG
                    value={joinUrl}
                    size={148}
                    bgColor="#ffffff"
                    fgColor="#24143f"
                    level="M"
                    aria-label={`QR code to join room ${code}`}
                  />
                ) : (
                  <div className="h-[148px] w-[148px] animate-pulse rounded-lg bg-[#24143f]/10" />
                )}
                <span className="font-display text-sm font-extrabold text-[#e6dcfb]">
                  Scan to join
                </span>
              </div>
            </section>

            <section className="relative rounded-[2.4rem_2.1rem_2.8rem_2.2rem/2.2rem_2.7rem_2.1rem_2.8rem] border-[2.5px] border-[#b9a3f0]/85 bg-[#171030]/90 p-5 text-[#ece4fb] shadow-[0_2px_0_rgba(3,2,8,0.5)] backdrop-blur-md md:p-6">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-2 rounded-[2rem_1.7rem_2.4rem_1.8rem/1.8rem_2.3rem_1.7rem_2.4rem] border-2 border-solid border-[#b9a3f0]/20"
              />
              <div className="relative flex items-center gap-2.5">
                <span className="flex h-10 w-10 -rotate-3 items-center justify-center rounded-[0.8rem_1.05rem_0.75rem_1.1rem/1rem_0.75rem_1.1rem_0.85rem] border-2 border-[#8b5cf6]/60 bg-[#101a33]/90 text-[#dbeafe] shadow-[0_2px_0_rgba(3,2,8,0.5)]">
                  <Settings2 className="h-5 w-5" strokeWidth={2.9} />
                </span>
                <h2 className="font-display text-2xl font-extrabold text-[#ece4fb]">
                  Room settings
                </h2>
              </div>
              <div className="relative mt-3 divide-y-2 divide-solid divide-[#ece4fb]/15">
                <SettingToggle
                  label="Auto-advance"
                  description="Move to the next screen on a timer after results and leaderboard."
                  checked={settings?.autoAdvance ?? false}
                  disabled={!connected}
                  onChange={(next) => updateSetting({ autoAdvance: next })}
                />
                <SettingToggle
                  label="Shuffle answer options"
                  description="Give every quizzer their own randomized option order on each question."
                  checked={settings?.shuffleOptions ?? false}
                  disabled={!connected}
                  onChange={(next) => updateSetting({ shuffleOptions: next })}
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
                  description="List this room on /browse so anyone can punch in."
                  checked={settings?.isPublic ?? false}
                  disabled={!connected}
                  onChange={(next) => updateSetting({ isPublic: next })}
                />
              </div>

              <div className="relative mt-4 border-t-2 border-solid border-[#b9a3f0]/20 pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="host-room-password"
                    className="font-display text-lg font-extrabold text-[#ece4fb]"
                  >
                    Room password
                  </label>
                  <Badge tone={settings?.hasPassword ? "lime" : "paper"} tilt={-1}>
                    {settings?.hasPassword ? "Password On" : "Open Door"}
                  </Badge>
                </div>
                {settings?.hasPassword ? (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                    <p className="max-w-sm font-sans text-sm font-semibold text-[#ece4fb]/80">
                      Share this password with players so they can join the room.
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
                  <div className="mt-3 flex flex-wrap items-stretch gap-2">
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
                      className="min-h-12 min-w-40 flex-1 rounded-[1rem_1.3rem_0.95rem_1.35rem/1.25rem_0.95rem_1.35rem_1.05rem] border-2 border-[#b9a3f0]/45 bg-[#1a1238]/80 px-3.5 py-2 font-sans text-base font-bold text-[#ece4fb] placeholder:text-[#ece4fb]/40 transition-colors focus:border-[#a78bfa] focus:bg-[#23164a] focus:outline-none focus:ring-4 focus:ring-[#c4b5fd]/20"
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
                !reduced && playerCount > 0 && connected ? { scale: [1, 1.018, 1] } : undefined
              }
              transition={{ duration: 1.9, repeat: Infinity, ease: "easeInOut" }}
            >
              <Button
                variant="sun"
                size="xl"
                onClick={handleStart}
                disabled={playerCount === 0 || !connected || starting}
                className="min-h-20 w-full text-2xl md:text-3xl"
              >
                <Play className="h-7 w-7" strokeWidth={3.2} />
                {starting
                  ? "Booting the chaos…"
                  : playerCount === 0
                    ? "Waiting for players…"
                    : "Start the Chaos"}
              </Button>
            </motion.div>
            <p className="text-center font-display text-base font-bold text-[#ece4fb]/90">
              {playerCount === 0
                ? "Share that code - the room comes alive the second players punch in."
                : "Everyone's seated. Hit go whenever the room feels full enough!"}
            </p>
          </div>

          <section className="relative flex flex-col rounded-[2.4rem_2rem_2.8rem_2.3rem/2.1rem_2.7rem_2.2rem_2.8rem] border-[2.5px] border-[#b9a3f0]/65 bg-[#1a1238]/72 p-4 text-[#ece4fb] shadow-[0_2px_0_rgba(3,2,8,0.5)] backdrop-blur-md md:p-6">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-2 rounded-[2rem_1.6rem_2.4rem_1.9rem/1.7rem_2.3rem_1.8rem_2.4rem] border-2 border-solid border-[#b9a3f0]/15"
            />
            <div className="relative flex flex-wrap items-center justify-between gap-3">
              <h2 className="flex items-center gap-2.5 font-display text-2xl font-extrabold md:text-3xl">
                <span className="flex h-10 w-10 rotate-2 items-center justify-center rounded-[1rem_1.3rem_0.95rem_1.35rem/1.25rem_0.95rem_1.35rem_1.05rem] border-2 border-[#8b5cf6]/60 bg-[#26102a]/90 text-[#ffe1e8] shadow-[0_2px_0_rgba(3,2,8,0.5)]">
                  <Users className="h-5 w-5" strokeWidth={2.9} />
                </span>
                In the lobby
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  aria-label={`${playerCount} ${playerCount === 1 ? "player" : "players"} in lobby`}
                  className="inline-flex items-center gap-1.5 rounded-[0.9rem_1.2rem_0.85rem_1.25rem/1.15rem_0.85rem_1.25rem_0.95rem] border-2 border-[#8b5cf6]/60 bg-[#1b1238]/90 px-3.5 py-1 font-mono text-lg font-bold text-[#e6dcfb] shadow-[0_2px_0_rgba(3,2,8,0.5)]"
                >
                  <NumberFlow value={playerCount} />
                  <span className="font-display text-sm font-extrabold">players</span>
                </span>
                <span
                  aria-label={`${spectatorCount} ${spectatorCount === 1 ? "spectator" : "spectators"} watching`}
                  className="inline-flex items-center gap-1.5 rounded-[0.9rem_1.2rem_0.85rem_1.25rem/1.15rem_0.85rem_1.25rem_0.95rem] border-2 border-[#8b5cf6]/60 bg-[#26102a]/90 px-3 py-1 font-mono text-sm font-bold text-[#e6dcfb] shadow-[0_2px_0_rgba(3,2,8,0.5)]"
                >
                  <Eye className="h-4 w-4" strokeWidth={2.9} />
                  <NumberFlow value={spectatorCount} />
                  <span className="font-display text-sm font-extrabold">watching</span>
                </span>
              </div>
            </div>

            {playerCount === 0 ? (
              <div className="relative mt-6 flex flex-1 flex-col items-center justify-center gap-3 rounded-[1.8rem_2.4rem_2rem_2.5rem/2.2rem_1.8rem_2.5rem_2rem] border-[2.5px] border-solid border-[#b9a3f0]/35 px-6 py-10 text-center">
                <LottieSlot name="waiting-lobby" size={100} />
                <p className="font-display text-2xl font-extrabold md:text-3xl">
                  Waiting for the first victim…
                </p>
                <p className="max-w-xs font-sans text-sm font-semibold text-[#ece4fb]/80">
                  As players join, their stickers pop in right here with a satisfying pop.
                </p>
              </div>
            ) : (
              <>
                <ul
                  aria-label="Lobby players"
                  className="relative mt-6 grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-3"
                >
                  <AnimatePresence initial={false}>
                    {shownPlayers.map((player) => {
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
                            "relative flex flex-col items-center gap-2",
                            !player.connected && "opacity-60 grayscale",
                          )}
                        >
                          <Avatar
                            seed={player.avatarSeed}
                            name={player.name}
                            size={68}
                            connected={player.connected}
                          />
                          <motion.span
                            className={cn(
                              "paper-card max-w-full -rotate-1 truncate px-3 py-0.5 font-display text-sm leading-tight font-extrabold",
                              NAME_TILTS[h % NAME_TILTS.length],
                            )}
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
                            <span className="absolute top-0 right-0 rounded-full border-2 border-[#8b5cf6]/60 bg-[#26102a]/90 px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#ece4fb]">
                              OFFLINE
                            </span>
                          ) : null}
                        </motion.li>
                      );
                    })}
                  </AnimatePresence>
                </ul>
                {playerCount > shownPlayers.length ? (
                  <p className="relative mt-4 text-center font-display text-sm font-bold text-[#ece4fb]/75">
                    Showing {shownPlayers.length} of {playerCount} players in the lobby.
                  </p>
                ) : null}
              </>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
