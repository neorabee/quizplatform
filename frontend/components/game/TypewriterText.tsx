"use client";

import { useEffect, useState } from "react";

/**
 * Character-by-character typewriter. When `enabled` is false (reduced motion)
 * it immediately shows the full target text.
 */
export function Typewriter({
  text,
  enabled = true,
  speedMs = 26,
  className,
}: {
  text: string;
  enabled?: boolean;
  speedMs?: number;
  className?: string;
}) {
  const [displayed, setDisplayed] = useState(enabled ? "" : text);

  useEffect(() => {
    if (!enabled) {
      setDisplayed(text);
      return;
    }
    setDisplayed("");
    let index = 0;
    const timer = setInterval(() => {
      index += 1;
      setDisplayed(text.slice(0, index));
      if (index >= text.length) {
        clearInterval(timer);
      }
    }, speedMs);
    return () => clearInterval(timer);
  }, [text, enabled, speedMs]);

  return <span className={className}>{displayed}</span>;
}
