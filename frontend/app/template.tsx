"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { useReducedMotionPreference } from "@/lib/motion";

export default function AppTemplate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "/";
  const reduced = useReducedMotionPreference();

  // Every route change starts at the top, even after a long scrolled screen.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  if (pathname === "/") {
    return <div className="relative">{children}</div>;
  }

  return (
    <motion.div
      initial={reduced ? { opacity: 0.85 } : { opacity: 0, y: 14, scale: 0.994 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={
        reduced
          ? { duration: 0.14, ease: "easeOut" }
          : { type: "spring", stiffness: 260, damping: 28, mass: 0.9 }
      }
      className="relative"
    >
      {children}
    </motion.div>
  );
}
