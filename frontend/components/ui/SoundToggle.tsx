"use client";

import { usePathname } from "next/navigation";
import { Volume2, VolumeX } from "lucide-react";
import { motion } from "motion/react";
import { useSoundMuted } from "@/lib/sound";
import { SPRING_WEIGHTED, useReducedMotionPreference } from "@/lib/motion";
import { cn } from "@/lib/cn";

export function SoundToggle({
  className,
  inline = false,
}: {
  className?: string;
  inline?: boolean;
}) {
  const pathname = usePathname() ?? "/";
  const [muted, toggleMute] = useSoundMuted();
  const reduced = useReducedMotionPreference();

  if (!inline && pathname === "/") {
    return null;
  }

  return (
    <motion.button
      type="button"
      onClick={toggleMute}
      aria-label={muted ? "Unmute game audio" : "Mute game audio"}
      aria-pressed={!muted}
      whileHover={reduced ? undefined : { y: -1 }}
      whileTap={reduced ? { opacity: 0.85 } : { y: 3, scaleX: 1.03, scaleY: 0.94 }}
      transition={SPRING_WEIGHTED}
      className={cn(
        inline
          ? "relative flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-[10px] border border-[#f3e9d6]/20 bg-[#17120e]/90 shadow-[0_3px_0_rgba(0,0,0,0.4)] transition-colors duration-200"
          : "fixed right-4 bottom-4 z-40 flex h-12 w-12 cursor-pointer items-center justify-center rounded-[10px] border border-[#f3e9d6]/20 bg-[#17120e]/90 shadow-[0_4px_0_rgba(0,0,0,0.4)] transition-colors duration-200",
        "focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#df4433]",
        muted
          ? "text-[#f3e9d6]/50 hover:border-[#f3e9d6]/35 hover:text-[#f3e9d6]/75"
          : "border-[#c92f22]/70 text-[#df4433] hover:border-[#c7a054] hover:text-[#c7a054]",
        className,
      )}
    >
      <motion.span
        key={muted ? "muted" : "live"}
        initial={reduced ? undefined : { scale: 0.7, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={SPRING_WEIGHTED}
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
