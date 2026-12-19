"use client";

import { Volume2, VolumeX } from "lucide-react";
import { motion } from "motion/react";
import { useSoundMuted } from "@/lib/sound";
import { SPRING_SNAPPY, useReducedMotionPreference } from "@/lib/motion";
import { cn } from "@/lib/cn";

export function SoundToggle({ className }: { className?: string }) {
  const [muted, toggleMute] = useSoundMuted();
  const reduced = useReducedMotionPreference();

  return (
    <motion.button
      type="button"
      onClick={toggleMute}
      aria-label={muted ? "Unmute game audio" : "Mute game audio"}
      aria-pressed={!muted}
      whileHover={reduced ? undefined : { scale: 1.07, rotate: muted ? 0 : -4 }}
      whileTap={reduced ? { opacity: 0.85 } : { x: 3, y: 3, boxShadow: "2px 2px 0px var(--ink)" }}
      transition={SPRING_SNAPPY}
      style={{ boxShadow: "5px 5px 0px var(--ink)" }}
      className={cn(
        "fixed right-4 bottom-4 z-40 flex h-12 w-12 cursor-pointer items-center justify-center rounded-full border-[3.5px] border-ink transition-colors",
        "focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-ink",
        muted ? "bg-paper text-ink/70" : "bg-sun text-ink",
        className,
      )}
    >
      {muted ? (
        <VolumeX className="h-6 w-6" strokeWidth={2.75} />
      ) : (
        <Volume2 className="h-6 w-6" strokeWidth={2.75} />
      )}
    </motion.button>
  );
}
