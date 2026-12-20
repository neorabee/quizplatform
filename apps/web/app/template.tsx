"use client";

import { motion } from "motion/react";
import { useReducedMotionPreference } from "@/lib/motion";

export default function AppTemplate({ children }: { children: React.ReactNode }) {
  const reduced = useReducedMotionPreference();

  return (
    <>
      <motion.div
        initial={reduced ? { opacity: 0.85 } : { opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={reduced ? { duration: 0.12 } : { type: "spring", stiffness: 420, damping: 32 }}
      >
        {children}
      </motion.div>

      {!reduced ? (
        <motion.div
          key="route-wipe"
          aria-hidden="true"
          initial={{ scaleX: 1 }}
          animate={{ scaleX: 0 }}
          transition={{ duration: 0.32, ease: "easeOut" }}
          style={{ transformOrigin: "right center" }}
          className="pointer-events-none fixed inset-0 z-[60] origin-right bg-sun"
        />
      ) : null}
    </>
  );
}
