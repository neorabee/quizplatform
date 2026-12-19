"use client";

import { useState } from "react";

export function GrainOverlay() {
  const [hasGrainAsset, setHasGrainAsset] = useState(true);

  if (!hasGrainAsset) {
    return null;
  }

  return (
    <>
      {/* Probe /assets/img/grain.png once; hide overlay cleanly if not yet downloaded */}
      <img
        src="/assets/img/grain.png"
        alt=""
        aria-hidden="true"
        className="hidden"
        onError={() => setHasGrainAsset(false)}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-50 opacity-[0.07]"
        style={{
          backgroundImage: "url('/assets/img/grain.png')",
          backgroundRepeat: "repeat",
        }}
      />
    </>
  );
}
