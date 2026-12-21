"use client";

import { usePathname } from "next/navigation";
import { AmbientBackdrop } from "./AmbientBackdrop";
import { DojoBackdrop } from "./DojoBackdrop";
import { DynamicBackdrop } from "./DynamicBackdrop";
import { GrainOverlay } from "./GrainOverlay";

export function AppBackdrop() {
  const pathname = usePathname() ?? "/";

  if (pathname === "/") {
    return <DojoBackdrop />;
  }

  return (
    <>
      <DynamicBackdrop />
      <AmbientBackdrop />
      <GrainOverlay />
    </>
  );
}
