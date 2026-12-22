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
      whileHover={reduced ? undefined : { scale: 1.08, rotate: -6 }}
      whileTap={reduced ? { opacity: 0.85 } : { scale: 0.92, rotate: 4 }}
      transition={SPRING_SNAPPY}
      className={cn(
        "fixed right-[max(1rem,env(safe-area-inset-right,0px))] bottom-[max(1rem,env(safe-area-inset-bottom,0px))] z-40 flex h-12 w-12 cursor-pointer items-center justify-center rounded-[1rem_1.3rem_0.95rem_1.35rem/1.25rem_0.9rem_1.35rem_1rem] border-[2.5px] backdrop-blur-xl transition-colors duration-200",
        "focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-amber-200",
        muted
          ? "border-[#fff4dc]/45 bg-[#1a1238]/85 text-[#fff4dc]/60 shadow-[0_4px_0_rgba(10,4,22,0.4)] hover:border-[#fff4dc]/75"
          : "-rotate-3 border-[#2b1947] bg-[#fde047] text-[#2a1637] shadow-[0_4px_0_#9a3412,0_0_26px_-6px_rgba(253,224,71,0.75)]",
        className,
      )}
    >
      <motion.span
        key={muted ? "muted" : "live"}
        initial={reduced ? undefined : { scale: 0.7, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={SPRING_SNAPPY}
        className="inline-flex"
      >
        {muted ? (
          <VolumeX className="h-5 w-5" strokeWidth={2.6} />
        ) : (
          <Volume2 className="h-5 w-5" strokeWidth={2.6} />
        )}
      </motion.span>
    </motion.button>
  );
}
