"use client";

import { useEffect, useMemo, useState } from "react";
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
        return `${style}:slam-${avatarNonce}-${idx}`;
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
      setJoinError(err instanceof Error ? err.message : "Couldn't slam into the room. Try again?");
      sound.play("wrong", 0.45);
    } finally {
      setJoining(false);
    }
  };

  if (checkState === "checking") {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-paper px-5 text-center">
        <LottieSlot name="loading-dots" size={76} />
        <h1 className="font-display text-3xl">Sizing up the room…</h1>
        <p className="font-bold text-ink/70">Checking code {formatRoomCode(code)}</p>
      </main>
    );
  }

  if (checkState === "error") {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-paper px-5 py-10">
        <div
          className="w-full max-w-lg rounded-3xl border-4 border-ink bg-paper p-6 text-center sm:p-8"
          style={{ boxShadow: "8px 8px 0px var(--ink)" }}
        >
          <Badge tone="wrong" tilt={-2}>
            Room Hiccup
          </Badge>
          <h1 className="mt-3 font-display text-3xl sm:text-4xl">Can&apos;t drop you in.</h1>
          <p className="mt-2 font-bold text-ink/80">{checkError}</p>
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
    <main className="min-h-screen bg-paper px-4 py-5 sm:px-6 md:py-8">
      <div className="mx-auto w-full max-w-4xl">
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

        <div className="mt-5 grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <section className="space-y-4">
            <div>
              <Badge tone="hot-pink" tilt={-2}>
                You&apos;re almost in
              </Badge>
              <h1 className="mt-3 font-display text-4xl leading-none tracking-tight sm:text-5xl">
                Pick a name and a face.
              </h1>
              {roomInfo?.quizTitle ? (
                <p className="mt-2 text-base font-extrabold text-ink/75">
                  Tonight&apos;s quiz:{" "}
                  <span className="underline decoration-[3px] decoration-sun underline-offset-4">
                    {roomInfo.quizTitle}
                  </span>
                </p>
              ) : null}
            </div>

            <div
              className="rounded-2xl border-4 border-ink bg-paper p-3"
              style={{ boxShadow: "5px 5px 0px var(--ink)" }}
            >
              <div className="grid grid-cols-2 gap-2" role="group" aria-label="Join as">
                <button
                  type="button"
                  aria-pressed={role === "player"}
                  onClick={() => {
                    setRole("player");
                    setJoinError(null);
                    sound.play("countdown-tick", 0.3);
                  }}
                  className={`inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border-[3px] border-ink px-3 font-display text-sm tracking-wide uppercase transition-colors ${
                    role === "player" ? "bg-ink text-paper" : "bg-paper text-ink hover:bg-sun"
                  }`}
                >
                  <Rocket className="h-4 w-4" strokeWidth={2.75} />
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
                  className={`inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border-[3px] border-ink px-3 font-display text-sm tracking-wide uppercase transition-colors ${
                    role === "spectator" ? "bg-ink text-paper" : "bg-paper text-ink hover:bg-sun"
                  }`}
                >
                  <Eye className="h-4 w-4" strokeWidth={2.75} />
                  Just Watching
                </button>
              </div>
              <p className="mt-2 text-center text-xs font-bold text-ink/65">
                {role === "spectator"
                  ? "Spectators watch the question, live answers, and leaderboard — no tapping answers."
                  : "Players race the clock, lock answers, and climb the leaderboard."}
              </p>
            </div>

            <div
              className="rounded-2xl border-4 border-ink bg-sun p-4 sm:p-5"
              style={{ boxShadow: "6px 6px 0px var(--ink)" }}
            >
              <Input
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
                    ? "Optional — we'll call you Watcher ####"
                    : "What should we holler on the podium?"
                }
                error={nameError ?? undefined}
                shakeKey={nameShakeKey}
                autoComplete="off"
                autoFocus
              />
              <p className="mt-2 font-mono text-[11px] font-bold text-ink/65 uppercase">
                {role === "spectator"
                  ? "Optional for spectators · leave blank for a random watcher name"
                  : `${name.trim().length}/${MAX_PLAYER_NAME_LENGTH} chars · duplicates get a number`}
              </p>

              {roomInfo?.requiresPassword ? (
                <div className="mt-4 border-t-[3px] border-dashed border-ink/35 pt-4">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <Badge tone="hot-pink" tilt={-1}>
                      Password Locked
                    </Badge>
                    <span className="font-mono text-[10px] font-bold text-ink/60 uppercase">
                      Stored hashed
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

            <div
              className="rounded-2xl border-4 border-ink bg-paper p-4 sm:p-5"
              style={{ boxShadow: "6px 6px 0px var(--ink)" }}
            >
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-xl tracking-wide uppercase">Pick your sticker</h2>
                <Button variant="lime" size="sm" onClick={rerollAvatars} pill>
                  <motion.span
                    animate={reduced ? undefined : { rotate: rerolls * 360 }}
                    transition={{ type: "spring", stiffness: 240, damping: 20 }}
                    className="inline-flex"
                  >
                    <Dices className="h-4 w-4" strokeWidth={2.75} />
                  </motion.span>
                  Re-roll
                </Button>
              </div>

              <div className="mt-4 grid grid-cols-4 gap-3 sm:gap-4">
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
                      whileHover={reduced ? undefined : { scale: 1.06, y: -2 }}
                      whileTap={reduced ? undefined : { scale: 0.94 }}
                      aria-label={`Choose avatar ${idx + 1}`}
                      aria-pressed={selected}
                      className="flex cursor-pointer items-center justify-center rounded-2xl p-1 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-violet"
                    >
                      <Avatar seed={seed} size={64} selected={selected} wiggle={selected} />
                    </motion.button>
                  );
                })}
              </div>
              {reduced ? null : (
                <p className="mt-2 text-center font-mono text-[11px] font-bold text-ink/55 uppercase">
                  Tap one — it&apos;ll wiggle so you know it&apos;s yours
                </p>
              )}
            </div>

            {joinError ? (
              <motion.div
                role="alert"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="rounded-2xl border-4 border-ink bg-wrong p-4 font-bold text-paper"
                style={{ boxShadow: "5px 5px 0px var(--ink)" }}
              >
                {joinError}
              </motion.div>
            ) : null}

            <Button
              variant="primary"
              size="xl"
              pill
              onClick={() => void handleJoin()}
              disabled={joining}
              className="w-full"
            >
              {joining
                ? role === "spectator"
                  ? "Grabbing a couch seat…"
                  : "Slamming in…"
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

          <aside className="space-y-4">
            <div
              className="rounded-[28px] border-4 border-ink bg-ink p-2.5"
              style={{ boxShadow: "8px 8px 0px var(--ink)" }}
            >
              <div className="overflow-hidden rounded-[18px] border-4 border-ink bg-violet text-paper">
                <div className="flex items-center justify-between gap-2 border-b-4 border-ink bg-paper px-3.5 py-2.5 text-ink">
                  <span className="font-display text-base">Live preview</span>
                  <span className="rounded-full border-2 border-ink bg-sun px-2 py-0.5 font-mono text-[10px] font-bold">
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
                    className="flex flex-col items-center px-4 py-6 text-center"
                  >
                    <Avatar
                      seed={avatarSeeds[selectedIndex] ?? avatarSeeds[0] ?? "fun-emoji:player"}
                      name={name || "You"}
                      size={96}
                      selected
                      wiggle={!reduced}
                    />
                    <p className="mt-4 font-display text-2xl break-words text-paper">
                      {name.trim() || "Your name here"}
                    </p>
                    <p className="mt-1 text-sm font-bold text-paper/80">
                      {role === "spectator"
                        ? "Spectator mode — grab a snack and watch the chaos."
                        : name.trim()
                          ? "Ready to steal the crown?"
                          : "Type a nickname so the room knows who to fear."}
                    </p>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
            <div className="rounded-2xl border-[3px] border-ink bg-paper p-4 text-sm font-bold text-ink/75">
              Heads up: refreshing or losing signal won&apos;t boot you — your seat saves itself on
              this device.
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}
