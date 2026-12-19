"use client";

import { useEffect, useState } from "react";
import { Lottie } from "lottie-react";
import {
  AlarmClock,
  Award,
  Check,
  Crown,
  Flame,
  Hourglass,
  PartyPopper,
  Rocket,
  Trophy,
  X,
} from "lucide-react";
import { motion } from "motion/react";
import { useReducedMotionPreference, SPRING_BOUNCY } from "@/lib/motion";
import { cn } from "@/lib/cn";

export type LottieSlotName =
  | "confetti-burst"
  | "confetti-cannon"
  | "check-correct"
  | "cross-wrong"
  | "trophy"
  | "crown"
  | "fire-streak"
  | "loading-dots"
  | "waiting-lobby"
  | "rocket"
  | "clock-tick"
  | "medal-1"
  | "medal-2"
  | "medal-3";

const lottieCache = new Map<LottieSlotName, Promise<Record<string, unknown> | null>>();

function loadLottieJson(name: LottieSlotName): Promise<Record<string, unknown> | null> {
  const cached = lottieCache.get(name);
  if (cached) return cached;

  const request = fetch(`/assets/lottie/${name}.json`)
    .then(async (res) => {
      if (!res.ok) return null;
      const json: unknown = await res.json();
      if (json && typeof json === "object" && "v" in json) {
        return json as Record<string, unknown>;
      }
      return null;
    })
    .catch(() => null);

  lottieCache.set(name, request);
  return request;
}

function FallbackGraphic({ name, reduced }: { name: LottieSlotName; reduced: boolean }) {
  if (name === "loading-dots") {
    return (
      <div className="flex items-center justify-center gap-1.5">
        {[0, 1, 2].map((idx) => (
          <motion.span
            key={idx}
            className="inline-block h-3 w-3 rounded-full border-2 border-ink bg-sun"
            animate={reduced ? { opacity: [0.4, 1, 0.4] } : { y: [0, -6, 0] }}
            transition={{
              duration: 0.65,
              delay: idx * 0.12,
              repeat: Infinity,
              ease: "easeInOut",
            }}
          />
        ))}
      </div>
    );
  }

  const config: Record<
    Exclude<LottieSlotName, "loading-dots">,
    { bg: string; icon: React.ReactNode; label?: string }
  > = {
    "confetti-burst": { bg: "bg-hot-pink text-paper", icon: <PartyPopper strokeWidth={2.75} /> },
    "confetti-cannon": { bg: "bg-sun text-ink", icon: <PartyPopper strokeWidth={2.75} /> },
    "check-correct": { bg: "bg-correct text-ink", icon: <Check strokeWidth={3.25} /> },
    "cross-wrong": { bg: "bg-wrong text-paper", icon: <X strokeWidth={3.25} /> },
    trophy: { bg: "bg-sun text-ink", icon: <Trophy strokeWidth={2.75} /> },
    crown: { bg: "bg-sun text-ink", icon: <Crown strokeWidth={2.75} /> },
    "fire-streak": { bg: "bg-tangerine text-ink", icon: <Flame strokeWidth={2.75} /> },
    "waiting-lobby": { bg: "bg-sky text-ink", icon: <Hourglass strokeWidth={2.75} /> },
    rocket: { bg: "bg-hot-pink text-paper", icon: <Rocket strokeWidth={2.75} /> },
    "clock-tick": { bg: "bg-sun text-ink", icon: <AlarmClock strokeWidth={2.75} /> },
    "medal-1": { bg: "bg-sun text-ink", icon: <Award strokeWidth={2.75} />, label: "1" },
    "medal-2": { bg: "bg-paper text-ink", icon: <Award strokeWidth={2.75} />, label: "2" },
    "medal-3": { bg: "bg-tangerine text-ink", icon: <Award strokeWidth={2.75} />, label: "3" },
  };

  const entry = config[name];

  return (
    <motion.div
      initial={reduced ? { opacity: 0 } : { scale: 0.75, rotate: -6 }}
      animate={reduced ? { opacity: 1 } : { scale: 1, rotate: 0 }}
      transition={SPRING_BOUNCY}
      className={cn(
        "relative flex h-full w-full items-center justify-center rounded-xl border-[3px] border-ink shadow-[3px_3px_0_var(--ink)]",
        entry.bg,
      )}
    >
      <span className="flex h-3/5 w-3/5 items-center justify-center [&>svg]:h-full [&>svg]:w-full">
        {entry.icon}
      </span>
      {entry.label ? (
        <span className="absolute -right-1.5 -bottom-1.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-ink bg-paper font-mono text-[11px] font-bold text-ink">
          {entry.label}
        </span>
      ) : null}
    </motion.div>
  );
}

export function LottieSlot({
  name,
  loop = true,
  autoplay = true,
  size = 56,
  className,
  label,
}: {
  name: LottieSlotName;
  loop?: boolean;
  autoplay?: boolean;
  size?: number;
  className?: string;
  label?: string;
}) {
  const reduced = useReducedMotionPreference();
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    let active = true;
    void loadLottieJson(name).then((loaded) => {
      if (!active) return;
      setData(loaded);
      setChecked(true);
    });
    return () => {
      active = false;
    };
  }, [name]);

  return (
    <div
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      style={{ width: size, height: size }}
      className={cn("inline-flex shrink-0 items-center justify-center", className)}
    >
      {data ? (
        <Lottie
          src={data}
          loop={reduced ? false : loop}
          autoplay={!reduced && autoplay}
          className="h-full w-full"
        />
      ) : checked ? (
        <FallbackGraphic name={name} reduced={reduced} />
      ) : null}
    </div>
  );
}
