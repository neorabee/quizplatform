"use client";

import { useState } from "react";
import { LayoutGroup, motion } from "motion/react";
import { Dices, Sparkles, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Input } from "@/components/ui/Input";
import { PinInput } from "@/components/ui/PinInput";
import { Avatar } from "@/components/game/Avatar";
import { AnswerTile } from "@/components/game/AnswerTile";
import { TimerBar } from "@/components/game/TimerBar";
import { ScoreboardRow } from "@/components/game/ScoreboardRow";
import { LottieSlot, type LottieSlotName } from "@/components/fx/LottieSlot";
import { FloatingShapes } from "@/components/fx/FloatingShapes";
import { fireConfettiBurst, fireConfettiCannons } from "@/lib/fx";
import { sound } from "@/lib/sound";

const ALL_LOTTIE_SLOTS: LottieSlotName[] = [
  "fire-streak",
  "crown",
  "trophy",
  "check-correct",
  "cross-wrong",
  "confetti-burst",
  "confetti-cannon",
  "loading-dots",
  "waiting-lobby",
  "rocket",
  "clock-tick",
  "medal-1",
  "medal-2",
  "medal-3",
];

const INITIAL_BOARD = [
  {
    id: "p1",
    name: "Nova",
    seed: "bottts:Nova",
    score: 2940,
    streak: 4,
    prevRank: 2,
    isYou: false,
    connected: true,
  },
  {
    id: "p2",
    name: "Ziggy",
    seed: "fun-emoji:Ziggy",
    score: 2785,
    streak: 3,
    prevRank: 4,
    isYou: true,
    connected: true,
  },
  {
    id: "p3",
    name: "Mochi",
    seed: "thumbs:Mochi",
    score: 2410,
    streak: 0,
    prevRank: 1,
    isYou: false,
    connected: true,
  },
  {
    id: "p4",
    name: "Biscuit",
    seed: "bottts:Biscuit",
    score: 1850,
    streak: 1,
    prevRank: 3,
    isYou: false,
    connected: false,
  },
];

export function DesignShowcaseClient() {
  const [pin, setPin] = useState("4459");
  const [pinError, setPinError] = useState(false);
  const [pinErrorKey, setPinErrorKey] = useState(0);

  const [nameVal, setNameVal] = useState("Captain Crunch");
  const [inputError, setInputError] = useState("");
  const [inputShakeKey, setInputShakeKey] = useState(0);

  const [selectedAvatar, setSelectedAvatar] = useState(0);
  const [rerollSalt, setRerollSalt] = useState(1);

  const [pickedAnswer, setPickedAnswer] = useState<number | null>(null);
  const [revealMode, setRevealMode] = useState(false);

  const [timerMs, setTimerMs] = useState(13500);
  const [board, setBoard] = useState(INITIAL_BOARD);

  const avatarSeeds = [
    `fun-emoji:Alpha-${rerollSalt}`,
    `bottts:Bravo-${rerollSalt}`,
    `thumbs:Charlie-${rerollSalt}`,
    `fun-emoji:Delta-${rerollSalt}`,
    `bottts:Echo-${rerollSalt}`,
    `thumbs:Foxtrot-${rerollSalt}`,
  ];

  const shuffleScores = () => {
    sound.play("rank-swap");
    setBoard((prev) => {
      const currentRanks = new Map(
        [...prev].sort((a, b) => b.score - a.score).map((item, idx) => [item.id, idx + 1]),
      );
      return prev
        .map((p) => {
          const boost = Math.floor(Math.random() * 950) + 150;
          return {
            ...p,
            prevRank: currentRanks.get(p.id) ?? 1,
            score: p.score + boost,
            streak: boost > 600 ? p.streak + 1 : 0,
          };
        })
        .sort((a, b) => b.score - a.score);
    });
  };

  return (
    <main className="relative min-h-screen overflow-x-hidden bg-paper px-5 py-10 md:px-12 md:py-14">
      <FloatingShapes />

      <div className="relative z-10 mx-auto max-w-6xl space-y-12">
        {/* Header */}
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-6">
          <div>
            <Badge tone="hot-pink" tilt={-2}>
              DEV QA PLAYGROUND · /_design
            </Badge>
            <h1 className="mt-3 font-display text-5xl tracking-tight text-ink md:text-7xl">
              QuizMeUp Design System
            </h1>
            <p className="mt-2 max-w-2xl text-lg font-bold text-ink/80">
              Dark neon arena tokens: deep glass panels, soft colored glows, spring transitions,
              luminous color + shape tiles, and zero-crash asset fallbacks.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Button
              variant="sun"
              size="md"
              onClick={() => {
                sound.play("fanfare");
                fireConfettiBurst();
              }}
            >
              <Sparkles className="h-5 w-5" strokeWidth={2.75} />
              Confetti Burst
            </Button>
            <Button
              variant="violet"
              size="md"
              onClick={() => {
                sound.play("fanfare");
                fireConfettiCannons();
              }}
            >
              Side Cannons
            </Button>
          </div>
        </header>

        {/* Color Palette */}
        <section className="space-y-4">
          <h2 className="font-display text-3xl">1. Palette & Phase Surfaces</h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
            {[
              { name: "Void", cls: "bg-[#070511] text-white", hex: "#05040C" },
              { name: "Glass", cls: "bg-paper text-ink", hex: "#0A0718" },
              { name: "Hot Pink", cls: "bg-hot-pink text-white", hex: "#FF4D9D" },
              { name: "Sun", cls: "bg-sun text-ink", hex: "#FBBF24" },
              { name: "Lime", cls: "bg-lime text-ink", hex: "#A3E635" },
              { name: "Sky", cls: "bg-sky text-ink", hex: "#38BDF8" },
              { name: "Violet", cls: "bg-violet text-white", hex: "#8B5CF6" },
              { name: "Tangerine", cls: "bg-tangerine text-ink", hex: "#FB923C" },
              { name: "Correct", cls: "bg-correct text-ink", hex: "#34D399" },
              { name: "Wrong", cls: "bg-wrong text-white", hex: "#FB7185" },
            ].map((swatch) => (
              <div
                key={swatch.name}
                style={{ boxShadow: "var(--shadow-sm)" }}
                className={`rounded-xl border border-white/10 p-4 ${swatch.cls}`}
              >
                <p className="font-display text-xl">{swatch.name}</p>
                <p className="mt-1 font-mono text-xs font-bold opacity-85">{swatch.hex}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Buttons, Badges & Cards */}
        <section className="space-y-4">
          <h2 className="font-display text-3xl">2. Glowing Buttons, Tilted Cards & Stickers</h2>
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="primary" size="lg" onClick={() => sound.play("answer-lock")}>
              Punch It In
            </Button>
            <Button variant="sun" size="lg" onClick={() => sound.play("join-pop")}>
              Host a Room
            </Button>
            <Button variant="lime" size="md">
              Lock Answer
            </Button>
            <Button variant="sky" size="md">
              Spectate
            </Button>
            <Button variant="tangerine" size="sm">
              Skip Round
            </Button>
            <Button variant="danger" size="sm">
              Kick Player
            </Button>
            <Button variant="paper" size="sm" disabled>
              Locked Out
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Badge tone="sun" tilt={-2}>
              STREAK ×4
            </Badge>
            <Badge tone="lime" pill={false} tilt={1}>
              LIVE ROOM
            </Badge>
            <Badge tone="sky">42 PLAYERS</Badge>
            <Badge tone="correct">LIGHTNING FAST +987</Badge>
            <Badge tone="wrong" tilt={-1}>
              OUCH. NEXT ONE.
            </Badge>
          </div>

          <div className="grid gap-6 pt-3 md:grid-cols-3">
            <Card tone="sun" tilt={-2} interactive>
              <p className="font-mono text-xs font-extrabold uppercase">Card · Tilt -2deg</p>
              <h3 className="mt-1 font-display text-2xl">Hover to Straighten</h3>
              <p className="mt-2 font-medium">
                Springs back to 0deg on hover with a soft colored halo instead of a hard shadow.
              </p>
            </Card>
            <Card tone="sky" tilt={1} radius="none" interactive>
              <p className="font-mono text-xs font-extrabold uppercase">Glass Panel</p>
              <h3 className="mt-1 font-display text-2xl">Ambient Depth</h3>
              <p className="mt-2 font-medium">
                Blurred neon glow and translucent layers keep every surface feeling deep and lit.
              </p>
            </Card>
            <Card tone="violet" tilt={2} interactive>
              <p className="font-mono text-xs font-extrabold uppercase">Lobby Tone</p>
              <h3 className="mt-1 font-display text-2xl">445 927</h3>
              <p className="mt-2 font-medium">
                Big projector-friendly contrast readable from 5 metres away.
              </p>
            </Card>
          </div>
        </section>

        {/* PIN Input & Text Input */}
        <section className="grid gap-8 md:grid-cols-2">
          <Card tone="paper" tilt={-1}>
            <h2 className="font-display text-2xl">3. Giant 6-Digit PIN Input</h2>
            <p className="mt-1 mb-5 text-sm font-bold text-ink/75">
              Got a code? Punch it in. Each digit squashes in with Space Mono numerals.
            </p>
            <PinInput
              value={pin}
              onChange={(next) => {
                setPinError(false);
                setPin(next);
              }}
              error={pinError}
              errorKey={pinErrorKey}
            />
            <div className="mt-5 flex flex-wrap gap-3">
              <Button
                variant="danger"
                size="sm"
                onClick={() => {
                  sound.play("wrong");
                  setPinError(true);
                  setPinErrorKey((k) => k + 1);
                }}
              >
                Trigger Wrong Code Shake
              </Button>
              <Button
                variant="paper"
                size="sm"
                onClick={() => {
                  setPinError(false);
                  setPin("804219");
                }}
              >
                Fill 804 219
              </Button>
            </div>
          </Card>

          <Card tone="paper" tilt={1}>
            <h2 className="font-display text-2xl">4. Form Input & Avatars</h2>
            <div className="mt-3">
              <Input
                label="Player Nickname"
                value={nameVal}
                onChange={(e) => {
                  setInputError("");
                  setNameVal(e.target.value);
                }}
                error={inputError}
                shakeKey={inputShakeKey}
                placeholder="Pick a bold handle…"
              />
              <div className="mt-3 flex gap-2">
                <Button
                  variant="tangerine"
                  size="sm"
                  onClick={() => {
                    setInputError("That nickname's way too shy. Try another!");
                    setInputShakeKey((k) => k + 1);
                  }}
                >
                  Test Error Shake
                </Button>
              </div>
            </div>

            <div className="mt-6">
              <div className="mb-3 flex items-center justify-between">
                <span className="font-display text-sm uppercase">Pick Your Sticker Avatar</span>
                <Button
                  variant="lime"
                  size="sm"
                  onClick={() => {
                    sound.play("whoosh");
                    setRerollSalt((s) => s + 1);
                  }}
                >
                  <Dices className="h-4 w-4" strokeWidth={2.75} />
                  Re-roll
                </Button>
              </div>
              <div className="flex flex-wrap gap-3">
                {avatarSeeds.map((seed, idx) => (
                  <motion.button
                    key={seed}
                    type="button"
                    onClick={() => setSelectedAvatar(idx)}
                    initial={{ scale: 0.7, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ delay: idx * 0.05, type: "spring", stiffness: 420, damping: 22 }}
                    className="cursor-pointer"
                  >
                    <Avatar
                      seed={seed}
                      size={60}
                      selected={selectedAvatar === idx}
                      wiggle={selectedAvatar === idx}
                      connected={idx !== 5}
                    />
                  </motion.button>
                ))}
              </div>
            </div>
          </Card>
        </section>

        {/* Answer Tiles */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-3xl">5. Color + Shape Answer Tiles</h2>
              <p className="text-sm font-bold text-ink/75">
                Color-blind safe: Pink Triangle · Sky Diamond · Sun Circle · Lime Square
              </p>
            </div>
            <div className="flex gap-2">
              <Button
                variant="sun"
                size="sm"
                onClick={() => {
                  setRevealMode((r) => !r);
                }}
              >
                {revealMode ? "Back to Active" : "Simulate Reveal (Sky Correct)"}
              </Button>
              <Button
                variant="paper"
                size="sm"
                onClick={() => {
                  setPickedAnswer(null);
                  setRevealMode(false);
                }}
              >
                Reset Selection
              </Button>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {[
              "Mercury - closest orbit, wild temperature swings",
              "Venus - thick runaway greenhouse clouds",
              "Mars - rusty iron oxide dust storms",
              "Jupiter - giant storm bigger than Earth",
            ].map((opt, idx) => (
              <AnswerTile
                key={opt}
                index={idx}
                label={opt}
                selected={pickedAnswer === idx}
                lockedOther={pickedAnswer !== null && pickedAnswer !== idx && !revealMode}
                reveal={revealMode ? (idx === 1 ? "correct" : "wrong") : "idle"}
                countBadge={revealMode ? [3, 19, 5, 2][idx] : undefined}
                onSelect={() => {
                  sound.play("answer-lock");
                  setPickedAnswer(idx);
                }}
              />
            ))}
          </div>
        </section>

        {/* Timer Bar */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-3xl">6. Synced Timer Bar</h2>
            <div className="flex flex-wrap gap-2">
              <Button variant="sun" size="sm" onClick={() => setTimerMs(18000)}>
                18s (Sun)
              </Button>
              <Button variant="tangerine" size="sm" onClick={() => setTimerMs(8000)}>
                8s (Tangerine)
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={() => {
                  sound.play("countdown-tick");
                  setTimerMs(4000);
                }}
              >
                4s (Panic Shake!)
              </Button>
            </div>
          </div>
          <TimerBar remainingMs={timerMs} totalMs={20000} showClockSlot />
        </section>

        {/* Live Leaderboard */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-3xl">7. Animated Layout Scoreboard</h2>
              <p className="text-sm font-bold text-ink/75">
                Rows overtake smoothly via Motion layoutId + NumberFlow point counters.
              </p>
            </div>
            <Button variant="lime" size="md" onClick={shuffleScores}>
              Simulate Round Points & Overtake
            </Button>
          </div>

          <Card tone="ink" className="space-y-3">
            <LayoutGroup id="design-leaderboard">
              {board.map((row, idx) => (
                <ScoreboardRow
                  key={row.id}
                  playerId={row.id}
                  rank={idx + 1}
                  previousRank={row.prevRank}
                  name={row.name}
                  avatarSeed={row.seed}
                  score={row.score}
                  streak={row.streak}
                  isYou={row.isYou}
                  connected={row.connected}
                  layoutIdPrefix="design-lb"
                />
              ))}
            </LayoutGroup>
          </Card>
        </section>

        {/* Lottie Slots & Audio Graceful Fallbacks */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-3xl">8. Asset Manifest Slots & Fallbacks</h2>
              <p className="text-sm font-bold text-ink/75">
                Downloaded Lottie JSON plays automatically; missing files render glowing neon
                fallback badges with zero errors.
              </p>
            </div>
            <Button
              variant="sky"
              size="sm"
              onClick={() => {
                sound.play("correct");
              }}
            >
              <Volume2 className="h-4 w-4" strokeWidth={2.75} />
              Test SFX Safe No-Op
            </Button>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 md:grid-cols-7">
            {ALL_LOTTIE_SLOTS.map((slot) => (
              <Card key={slot} tone="paper" className="flex flex-col items-center gap-2 p-3">
                <LottieSlot name={slot} size={52} label={slot} />
                <span className="text-center font-mono text-[11px] font-bold break-all">
                  {slot}
                </span>
              </Card>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
