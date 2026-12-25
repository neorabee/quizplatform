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
            className="inline-block h-3.5 w-3.5 rounded-full border-2 border-[#8b5cf6]/60 bg-[#1b1238]/90 shadow-[0_2px_0_rgba(3,2,8,0.5)]"
            animate={
              reduced ? { opacity: [0.4, 1, 0.4] } : { y: [0, -6, 0], opacity: [0.55, 1, 0.55] }
            }
            transition={{
              duration: 0.7,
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
    { classes: string; icon: React.ReactNode; label?: string }
  > = {
    "confetti-burst": {
      classes: "border-[#8b5cf6]/60 bg-[#26102a]/90 text-[#ffe1e8]",
      icon: <PartyPopper strokeWidth={2.3} />,
    },
    "confetti-cannon": {
      classes: "border-[#8b5cf6]/60 bg-[#101a33]/90 text-[#dbeafe]",
      icon: <PartyPopper strokeWidth={2.3} />,
    },
    "check-correct": {
      classes: "border-[#8b5cf6]/60 bg-[#101a33]/90 text-[#dbeafe]",
      icon: <Check strokeWidth={3} />,
    },
    "cross-wrong": {
      classes: "border-[#8b5cf6]/60 bg-[#26102a]/90 text-[#ffe1e8]",
      icon: <X strokeWidth={3} />,
    },
    trophy: {
      classes: "border-[#8b5cf6]/60 bg-[#1b1238]/90 text-[#e6dcfb]",
      icon: <Trophy strokeWidth={2.3} />,
    },
    crown: {
      classes: "border-[#8b5cf6]/60 bg-[#1b1238]/90 text-[#e6dcfb]",
      icon: <Crown strokeWidth={2.3} />,
    },
    "fire-streak": {
      classes: "border-[#8b5cf6]/60 bg-[#1b1238]/90 text-[#ffe1e8]",
      icon: <Flame strokeWidth={2.3} />,
    },
    "waiting-lobby": {
      classes: "border-[#8b5cf6]/60 bg-[#101a33]/90 text-[#dbeafe]",
      icon: <Hourglass strokeWidth={2.3} />,
    },
    rocket: {
      classes: "border-[#8b5cf6]/60 bg-[#26102a]/90 text-[#ede4ff]",
      icon: <Rocket strokeWidth={2.3} />,
    },
    "clock-tick": {
      classes: "border-[#8b5cf6]/60 bg-[#1b1238]/90 text-[#e6dcfb]",
      icon: <AlarmClock strokeWidth={2.3} />,
    },
    "medal-1": {
      classes: "border-[#8b5cf6]/60 bg-[#1b1238]/90 text-[#e6dcfb]",
      icon: <Award strokeWidth={2.3} />,
      label: "1",
    },
    "medal-2": {
      classes: "border-[#8b5cf6]/60 bg-[#101a33]/90 text-[#e2e8f0]",
      icon: <Award strokeWidth={2.3} />,
      label: "2",
    },
    "medal-3": {
      classes: "border-[#8b5cf6]/60 bg-[#1b1238]/90 text-[#ffe1e8]",
      icon: <Award strokeWidth={2.3} />,
      label: "3",
    },
  };

  const entry = config[name];

  return (
    <motion.div
      initial={reduced ? { opacity: 0 } : { scale: 0.72, rotate: -9, opacity: 0 }}
      animate={reduced ? { opacity: 1 } : { scale: 1, rotate: -3, opacity: 1 }}
      transition={SPRING_BOUNCY}
      className={cn(
        "relative flex h-full w-full items-center justify-center rounded-[1.1rem_1.4rem_1.05rem_1.45rem/1.35rem_1.05rem_1.45rem_1.15rem] border-[2.5px] shadow-[0_2px_0_rgba(3,2,8,0.5)]",
        entry.classes,
      )}
    >
      <span className="flex h-3/5 w-3/5 items-center justify-center [&>svg]:h-full [&>svg]:w-full">
        {entry.icon}
      </span>
      {entry.label ? (
        <span className="absolute -right-2 -bottom-2 flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#8b5cf6]/60 bg-[#26102a]/90 font-mono text-xs font-bold text-[#e6dcfb]">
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
