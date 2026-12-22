"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, Dices, Eye, Rocket } from "lucide-react";
import {
  MAX_PLAYER_NAME_LENGTH,
  SOCKET_EVENTS,
  formatRoomCode,
  type RoomCheckResult,
  type RoomJoinAck,
} from "@quizblast/shared";
import { checkRoomCode } from "@/lib/api";
import { getSocketClient, ensureSocketConnected, emitWithAck } from "@/lib/socket";
import { wireRoomEvents } from "@/lib/roomEvents";
import { setPlayerSession } from "@/lib/session";
import { sound } from "@/lib/sound";
import { SPRING_BOUNCY, useReducedMotionPreference } from "@/lib/motion";
import { Avatar } from "@/components/game/Avatar";
import { LottieSlot } from "@/components/fx/LottieSlot";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

const AVATAR_STYLES = ["fun-emoji", "bottts", "thumbs"] as const;
const AVATAR_COUNT = 8;
const NAME_PATTERN = /^[A-Za-z0-9 _\-'.]+$/;

type CheckState = "checking" | "ready" | "error";

export function JoinRoomClient({ code }: { code: string }) {
  const router = useRouter();
  const reduced = useReducedMotionPreference();

  const [checkState, setCheckState] = useState<CheckState>("checking");
  const [roomInfo, setRoomInfo] = useState<RoomCheckResult | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);
  const [nameShakeKey, setNameShakeKey] = useState(0);
  const [role, setRole] = useState<"player" | "spectator">("player");
  const [password, setPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordShakeKey, setPasswordShakeKey] = useState(0);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [avatarNonce, setAvatarNonce] = useState(1);
  const [rerolls, setRerolls] = useState(0);
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (checkState !== "ready" || role !== "player") return;
    if (
      typeof window === "undefined" ||
      !window.matchMedia("(hover: hover) and (pointer: fine)").matches
    ) {
      return;
    }
    nameInputRef.current?.focus();
  }, [checkState, role]);

  useEffect(() => {
    let active = true;
    const cleanCode = code.replace(/\D/g, "");
    if (cleanCode.length !== 6) {
      setCheckState("error");
      setCheckError("That code doesn't look like six digits. Try again from the start?");
      return;
    }
    setCheckState("checking");
    void checkRoomCode(cleanCode)
      .then((result) => {
        if (!active) return;
        if (!result.exists) {
          setCheckState("error");
          setCheckError("That code's not live. Double-check it?");
          return;
        }
        if (result.phase === "ENDED") {
          setCheckState("error");
          setCheckError("That game already wrapped. Ask the host for a fresh room?");
          return;
        }
        if (result.locked) {
          setCheckState("error");
          setCheckError("That room's locked tight right now. Knock on the host's door?");
          return;
        }
        setRoomInfo(result);
        setCheckState("ready");
      })
      .catch((err: unknown) => {
        if (!active) return;
        setCheckState("error");
        setCheckError(err instanceof Error ? err.message : "Couldn't check that room code.");
      });

    return () => {
      active = false;
    };
  }, [code]);

  const avatarSeeds = useMemo(
    () =>
      Array.from({ length: AVATAR_COUNT }, (_, idx) => {
        const style = AVATAR_STYLES[idx % AVATAR_STYLES.length] ?? "fun-emoji";
        return `${style}:punch-${avatarNonce}-${idx}`;
      }),
    [avatarNonce],
  );

  const rerollAvatars = () => {
    setRerolls((r) => r + 1);
    setAvatarNonce((n) => n + 1);
    setSelectedIndex(0);
    sound.play("whoosh", 0.45);
  };

  const validateName = (raw: string): string | null => {
    const cleaned = raw.trim().replace(/\s+/g, " ");
    if (!cleaned) return "Give 'em a name to shout at the leaderboard.";
    if (cleaned.length > MAX_PLAYER_NAME_LENGTH) {
      return `Keep it to ${MAX_PLAYER_NAME_LENGTH} characters or fewer.`;
    }
    if (!NAME_PATTERN.test(cleaned)) {
      return "Letters, numbers, spaces, dashes, underscores, apostrophes only.";
    }
    return null;
  };

  const handleJoin = async () => {
    if (joining || checkState !== "ready") return;
    setJoinError(null);
    setPasswordError(null);

    const isSpectator = role === "spectator";
    const trimmedName = name.trim().replace(/\s+/g, " ");

    if (!isSpectator || trimmedName.length > 0) {
      const validationError = validateName(name);
      if (validationError) {
        setNameError(validationError);
        setNameShakeKey((k) => k + 1);
        sound.play("wrong", 0.45);
        return;
      }
    }
    setNameError(null);

    if (roomInfo?.requiresPassword && password.trim().length === 0) {
      setPasswordError("This room needs a password to enter.");
      setPasswordShakeKey((k) => k + 1);
      sound.play("wrong", 0.45);
      return;
    }

    setJoining(true);
    try {
      const socket = getSocketClient();
      wireRoomEvents(socket);
      await ensureSocketConnected(socket);

      const finalName = isSpectator
        ? trimmedName || `Watcher ${Math.floor(100 + Math.random() * 900)}`
        : trimmedName;
      const avatarSeed = avatarSeeds[selectedIndex] ?? avatarSeeds[0] ?? "fun-emoji:player";
      const ack = await emitWithAck<RoomJoinAck>(socket, SOCKET_EVENTS.ROOM_JOIN, {
        code,
        name: finalName,
        avatarSeed,
        role,
        ...(password.trim().length > 0 ? { password: password.trim() } : {}),
      });

      if (!ack.ok) {
        if (ack.error.code === "invalid_password" || ack.error.code === "password_required") {
          setPasswordError(ack.error.message);
          setPasswordShakeKey((k) => k + 1);
        } else {
          setJoinError(ack.error.message);
        }
        sound.play("wrong", 0.45);
        return;
      }

      setPlayerSession(code, {
        playerId: ack.playerId,
        reconnectToken: ack.reconnectToken,
        name: ack.name,
        avatarSeed: ack.avatarSeed,
        role: ack.role === "spectator" ? "spectator" : "player",
      });
      sound.play("join-pop");
      router.push(ack.role === "spectator" ? `/spectate/${code}` : `/play/${code}`);
    } catch (err) {
      setJoinError(
        err instanceof Error ? err.message : "Couldn't punch in to the room. Try again?",
      );
      sound.play("wrong", 0.45);
    } finally {
      setJoining(false);
    }
  };

  if (checkState === "checking") {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-5 text-center text-[#fff7e8]">
        <LottieSlot name="loading-dots" size={76} />
        <h1 className="font-display text-4xl font-extrabold">Sizing up the room…</h1>
        <p className="font-display text-base font-bold text-[#fff4dc]/80">
          Checking code {formatRoomCode(code)}
        </p>
      </main>
    );
  }

  if (checkState === "error") {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center px-5 py-10">
        <div className="paper-card relative w-full max-w-lg rotate-[-0.8deg] p-6 text-center sm:p-8">
          <span className="tape -top-3 left-1/2 -ml-9 !w-20 !bg-[#fda4af]/85" aria-hidden="true" />
          <Badge tone="wrong" tilt={-2}>
            Room Hiccup
          </Badge>
          <h1 className="mt-3 font-display text-4xl leading-none font-extrabold text-[#24143f] sm:text-5xl">
            Can&apos;t drop you in.
          </h1>
          <p className="mt-3 font-sans text-base font-bold text-[#24143f]/80">{checkError}</p>
          <div className="mt-6 flex justify-center">
            <Link href="/">
              <Button variant="sun" size="md">
                <ArrowLeft className="h-5 w-5" strokeWidth={2.75} />
                Back to the PIN Pad
              </Button>
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen px-4 py-5 text-[#fff7e8] sm:px-6 md:py-8">
      <div className="mx-auto w-full max-w-5xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/">
            <Button variant="paper" size="sm">
              <ArrowLeft className="h-4 w-4" strokeWidth={2.75} />
              Change Code
            </Button>
          </Link>
          <Badge tone="violet" tilt={1}>
            Room {formatRoomCode(code)}
          </Badge>
        </div>

        <div className="mt-6 grid gap-7 md:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
          <section className="space-y-5">
            <div>
              <Badge tone="hot-pink" tilt={-2}>
                You&apos;re almost in
              </Badge>
              <h1
                className="mt-4 font-display text-5xl leading-[0.92] font-extrabold tracking-tight sm:text-6xl"
                style={{ textShadow: "4px 5px 0 rgba(10, 4, 22, 0.42)" }}
              >
                Pick a name and a face.
              </h1>
              {roomInfo?.quizTitle ? (
                <p className="mt-3 font-display text-lg font-bold text-[#fff4dc]/90">
                  Tonight&apos;s quiz:{" "}
                  <span className="text-[#fde047] underline decoration-[3px] decoration-[#ff8fc4] underline-offset-4">
                    {roomInfo.quizTitle}
                  </span>
                </p>
              ) : null}
            </div>

            <div>
              <div className="grid grid-cols-2 gap-3" role="group" aria-label="Join as">
                <button
                  type="button"
                  aria-pressed={role === "player"}
                  onClick={() => {
                    setRole("player");
                    setJoinError(null);
                    sound.play("countdown-tick", 0.3);
                  }}
                  className={`inline-flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-[1.1rem_1.5rem_1.2rem_1.6rem/1.4rem_1.1rem_1.6rem_1.2rem] border-[2.5px] px-3 font-display text-base font-extrabold transition-all duration-200 ${
                    role === "player"
                      ? "-rotate-1 border-[#2b1947] bg-[#fde047] text-[#2a1637] shadow-[3px_4px_0_rgba(10,4,22,0.42)]"
                      : "border-[#fff4dc]/35 bg-[#1a1238]/70 text-[#fff4dc]/80 hover:border-[#fff4dc]/70 hover:text-[#fff4dc]"
                  }`}
                >
                  <Rocket className="h-5 w-5" strokeWidth={2.7} />
                  I&apos;m Playing
                </button>
                <button
                  type="button"
                  aria-pressed={role === "spectator"}
                  onClick={() => {
                    setRole("spectator");
                    setJoinError(null);
                    sound.play("countdown-tick", 0.3);
                  }}
                  className={`inline-flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-[1.1rem_1.5rem_1.2rem_1.6rem/1.4rem_1.1rem_1.6rem_1.2rem] border-[2.5px] px-3 font-display text-base font-extrabold transition-all duration-200 ${
                    role === "spectator"
                      ? "rotate-1 border-[#2b1947] bg-[#7dd3fc] text-[#0c2a44] shadow-[3px_4px_0_rgba(10,4,22,0.42)]"
                      : "border-[#fff4dc]/35 bg-[#1a1238]/70 text-[#fff4dc]/80 hover:border-[#fff4dc]/70 hover:text-[#fff4dc]"
                  }`}
                >
                  <Eye className="h-5 w-5" strokeWidth={2.7} />
                  Just Watching
                </button>
              </div>
              <p className="mt-2.5 text-center font-sans text-sm font-bold text-[#fff4dc]/80">
                {role === "spectator"
                  ? "Spectators watch the question, live answers, and leaderboard - no tapping answers."
                  : "Players race the clock, lock answers, and climb the leaderboard."}
              </p>
            </div>

            <div className="relative rounded-[1.8rem_2.3rem_2rem_2.5rem/2.2rem_1.8rem_2.5rem_2rem] border-[2.5px] border-[#fde047]/75 bg-[radial-gradient(90%_80%_at_10%_0%,rgba(253,224,71,0.2)_0%,transparent_58%),linear-gradient(150deg,rgba(61,42,16,0.78)_0%,rgba(36,22,54,0.88)_100%)] p-4 shadow-[0_6px_0_rgba(10,4,22,0.36)] backdrop-blur-md sm:p-5">
              <Input
                ref={nameInputRef}
                label="Your nickname"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (nameError) setNameError(null);
                  if (joinError) setJoinError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    void handleJoin();
                  }
                }}
                maxLength={MAX_PLAYER_NAME_LENGTH}
                placeholder={
                  role === "spectator"
                    ? "Optional - we'll call you Watcher ####"
                    : "What should we holler on the podium?"
                }
                error={nameError ?? undefined}
                shakeKey={nameShakeKey}
                autoComplete="off"
              />
              <p className="mt-2 font-display text-sm font-bold text-[#fff4dc]/80">
                {role === "spectator"
                  ? "Optional for spectators · leave blank for a random watcher name"
                  : `${name.trim().length}/${MAX_PLAYER_NAME_LENGTH} chars · duplicates get a number`}
              </p>

              {roomInfo?.requiresPassword ? (
                <div className="mt-4 border-t-2 border-solid border-[#fff4dc]/20 pt-4">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <Badge tone="hot-pink" tilt={-1}>
                      Password Locked
                    </Badge>
                    <span className="font-display text-sm font-bold text-[#fff4dc]/80">
                      Ask the host for it
                    </span>
                  </div>
                  <Input
                    label="Room password"
                    type="password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (passwordError) setPasswordError(null);
                      if (joinError) setJoinError(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        void handleJoin();
                      }
                    }}
                    maxLength={64}
                    placeholder="Whisper the secret word…"
                    error={passwordError ?? undefined}
                    shakeKey={passwordShakeKey}
                    autoComplete="off"
                  />
                </div>
              ) : null}
            </div>

            <div className="relative rounded-[2rem_2.4rem_2.1rem_2.6rem/2.3rem_2rem_2.6rem_2.2rem] border-[2.5px] border-[#fff4dc]/60 bg-[radial-gradient(90%_80%_at_10%_0%,rgba(196,181,253,0.22)_0%,transparent_58%),linear-gradient(150deg,rgba(36,24,82,0.84)_0%,rgba(14,9,32,0.86)_100%)] p-4 shadow-[0_6px_0_rgba(10,4,22,0.36)] backdrop-blur-md sm:p-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-2xl font-extrabold text-[#fff7e8]">
                  Pick your sticker
                </h2>
                <Button variant="lime" size="sm" onClick={rerollAvatars}>
                  <motion.span
                    animate={reduced ? undefined : { rotate: rerolls * 360 }}
                    transition={{ type: "spring", stiffness: 240, damping: 20 }}
                    className="inline-flex"
                  >
                    <Dices className="h-4 w-4" strokeWidth={2.9} />
                  </motion.span>
                  Re-roll
                </Button>
              </div>

              <div className="mt-5 grid grid-cols-4 gap-3 sm:gap-4">
                {avatarSeeds.map((seed, idx) => {
                  const selected = selectedIndex === idx;
                  return (
                    <motion.button
                      key={seed}
                      type="button"
                      onClick={() => {
                        setSelectedIndex(idx);
                        sound.play("countdown-tick", 0.35);
                      }}
                      initial={{ opacity: 0, scale: 0.55, rotate: idx % 2 === 0 ? -6 : 6 }}
                      animate={{ opacity: 1, scale: 1, rotate: 0 }}
                      transition={{
                        type: "spring",
                        stiffness: 420,
                        damping: 22,
                        delay: reduced ? 0 : idx * 0.05,
                      }}
                      whileHover={reduced ? undefined : { scale: 1.07, y: -3, rotate: -2 }}
                      whileTap={reduced ? undefined : { scale: 0.94 }}
                      aria-label={`Choose avatar ${idx + 1}`}
                      aria-pressed={selected}
                      className="flex cursor-pointer items-center justify-center rounded-[1.4rem] p-1 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-amber-200"
                    >
                      <Avatar
                        seed={seed}
                        size={64}
                        selected={selected}
                        wiggle={selected}
                        className={
                          !selected && !reduced ? "opacity-85 hover:opacity-100" : undefined
                        }
                      />
                    </motion.button>
                  );
                })}
              </div>
              {reduced ? null : (
                <p className="mt-3 text-center font-display text-sm font-bold text-[#fff4dc]/80">
                  Tap one - it&apos;ll wiggle so you know it&apos;s yours
                </p>
              )}
            </div>

            {joinError ? (
              <motion.div
                role="alert"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="rounded-[1.1rem_1.4rem_1.05rem_1.45rem/1.35rem_1.05rem_1.45rem_1.15rem] border-[2.5px] border-[#2b1947] bg-[#fda4af] p-4 font-display text-base font-extrabold text-[#3d0a1c] shadow-[3px_4px_0_rgba(10,4,22,0.4)]"
              >
                {joinError}
              </motion.div>
            ) : null}

            <Button
              variant="primary"
              size="xl"
              onClick={() => void handleJoin()}
              disabled={joining}
              className="min-h-18 w-full text-2xl"
            >
              {joining
                ? role === "spectator"
                  ? "Grabbing a couch seat…"
                  : "Punching in…"
                : role === "spectator"
                  ? "Watch the Chaos"
                  : "Lock Me In"}
              {role === "spectator" ? (
                <Eye className="h-6 w-6" strokeWidth={3} />
              ) : (
                <ArrowRight className="h-6 w-6" strokeWidth={3} />
              )}
            </Button>
          </section>

          <aside className="space-y-5">
            <div className="relative rotate-[0.8deg] rounded-[2rem_2.5rem_2.1rem_2.7rem/2.4rem_2rem_2.7rem_2.2rem] border-[2.5px] border-[#fff4dc] bg-[#24143f] p-2.5 shadow-[0_8px_0_rgba(10,4,22,0.42)]">
              <span
                aria-hidden="true"
                className="tape -top-3 left-1/2 -ml-9 !w-20 !bg-[#7dd3fc]/80"
              />
              <div className="overflow-hidden rounded-[1.6rem_2rem_1.7rem_2.2rem/2rem_1.6rem_2.2rem_1.8rem] bg-[radial-gradient(95%_80%_at_50%_0%,#8b5cf6_0%,#5b21b6_46%,#1c1240_100%)] text-white">
                <div className="flex items-center justify-between gap-2 border-b-2 border-solid border-white/25 px-3.5 py-2.5">
                  <span className="font-display text-lg font-extrabold">Live preview</span>
                  <span className="paper-card rotate-2 px-2 py-0.5 font-mono text-[11px] font-bold">
                    {formatRoomCode(code)}
                  </span>
                </div>
                <AnimatePresence mode="wait">
                  <motion.div
                    key={`${selectedIndex}-${avatarNonce}-${name.trim() || "nameless"}`}
                    initial={reduced ? { opacity: 0 } : { opacity: 0, y: 10, rotate: -1 }}
                    animate={{ opacity: 1, y: 0, rotate: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={SPRING_BOUNCY}
                    className="flex flex-col items-center px-4 py-7 text-center"
                  >
                    <Avatar
                      seed={avatarSeeds[selectedIndex] ?? avatarSeeds[0] ?? "fun-emoji:player"}
                      name={name || "You"}
                      size={96}
                      selected
                      wiggle={!reduced}
                    />
                    <p className="mt-4 font-display text-3xl font-extrabold break-words text-white drop-shadow-[0_2px_0_rgba(40,10,70,0.4)]">
                      {name.trim() || "Your name here"}
                    </p>
                    <p className="mt-2 max-w-xs font-sans text-sm font-bold text-[#fff4dc]/90">
                      {role === "spectator"
                        ? "Spectator mode - grab a snack and watch the chaos."
                        : name.trim()
                          ? "Ready to steal the crown?"
                          : "Type a nickname so the room knows who to fear."}
                    </p>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
            <div className="paper-card rotate-[-1deg] p-4 font-sans text-sm font-bold">
              Heads up: refreshing or losing signal won&apos;t boot you - your seat saves itself on
              this device.
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}
