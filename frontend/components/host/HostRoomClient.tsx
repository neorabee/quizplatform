"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { ArrowLeft, ShieldAlert } from "lucide-react";
import { useServerClock } from "@/lib/clock";
import { getHostToken } from "@/lib/owner";
import { useRoomStore } from "@/lib/store";
import { useRoomRejoin } from "@/lib/useRoomRejoin";
import { LottieSlot } from "@/components/fx/LottieSlot";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { HostControlBar } from "./HostControlBar";
import { HostGameScreens } from "./HostGameScreens";
import { HostLobby } from "./HostLobby";

export function HostRoomClient({ code }: { code: string }) {
  const [hostToken, setHostToken] = useState<string | null | "loading">("loading");

  useEffect(() => {
    setHostToken(getHostToken(code));
  }, [code]);

  const hasToken = hostToken !== "loading" && hostToken !== null;
  const rejoin = useRoomRejoin({
    code,
    hostToken: hasToken ? hostToken : null,
    enabled: hasToken,
  });

  // Keep the synced server clock warm while hosting (§7.3)
  const clock = useServerClock();

  const phase = useRoomStore((s) => s.phase);
  const connected = useRoomStore((s) => s.connected);

  if (hostToken === "loading" || (hasToken && phase === null && rejoin.status === "connecting")) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center text-[#ece4fb]">
        <LottieSlot name="loading-dots" size={78} />
        <h1 className="font-display text-4xl font-extrabold md:text-5xl">Opening your room…</h1>
        <p className="font-sans font-bold text-[#ece4fb]/85">Getting the projector warmed up.</p>
      </main>
    );
  }

  if (hostToken === null || (rejoin.status === "error" && phase === null)) {
    const message =
      hostToken === null
        ? "Host session not found on this device. Head back to your crate and hit Host This again."
        : (rejoin.error ?? "Couldn't connect to that room.");
    return (
      <main className="flex min-h-screen flex-col items-center justify-center px-5 py-10 text-[#ece4fb]">
        <div className="paper-card w-full max-w-lg rotate-[0.8deg] p-6 text-center">
          <div className="flex justify-center">
            <Badge tone="wrong" tilt={-2}>
              Room Hiccup
            </Badge>
          </div>
          <div className="mt-4 flex justify-center">
            <LottieSlot name="cross-wrong" size={70} />
          </div>
          <h1 className="mt-3 font-display text-4xl font-extrabold text-[#e6dcfb]">
            Couldn&apos;t open that room.
          </h1>
          <p className="mt-2 font-sans font-bold text-[#e6dcfb]/80">{message}</p>
          <div className="mt-6 flex justify-center">
            <Link href="/host/library">
              <Button variant="sun" size="md">
                <ArrowLeft className="h-5 w-5" strokeWidth={2.75} />
                Back to the Crate
              </Button>
            </Link>
          </div>
        </div>
      </main>
    );
  }

  if (phase === null) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center text-[#ece4fb]">
        <LottieSlot name="loading-dots" size={78} />
        <h1 className="font-display text-4xl font-extrabold md:text-5xl">Syncing the lobby…</h1>
        <p className="font-sans font-bold text-[#ece4fb]/85">
          Room <span className="font-mono">{code}</span>
        </p>
      </main>
    );
  }

  if (phase === "LOBBY") {
    return (
      <>
        <HostLobby code={code} />
        <HostControlBar />
        {!connected ? <HostReconnectBanner /> : null}
      </>
    );
  }

  return (
    <>
      <HostGameScreens offsetMs={clock.offsetMs} />
      <HostControlBar />
      {!connected ? <HostReconnectBanner /> : null}
    </>
  );
}

function HostReconnectBanner() {
  return (
    <motion.div
      role="status"
      initial={{ opacity: 0, y: -16 }}
      animate={{ opacity: 1, y: 0 }}
      className="fixed top-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-[1.1rem_1.4rem_1.05rem_1.45rem/1.35rem_1.05rem_1.45rem_1.15rem] border-[2.5px] border-[#8b5cf6]/60 bg-[#26102a]/90 px-4 py-2.5 font-display text-sm font-extrabold text-[#ffe1e8] shadow-[0_2px_0_rgba(3,2,8,0.5)]"
    >
      <ShieldAlert className="h-5 w-5" strokeWidth={2.75} />
      Connection wobble - reconnecting the room…
    </motion.div>
  );
}
