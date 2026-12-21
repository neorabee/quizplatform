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
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-violet px-6 text-center text-paper">
        <LottieSlot name="loading-dots" size={78} />
        <h1 className="font-display text-3xl md:text-4xl">Opening your room…</h1>
        <p className="font-bold text-paper/85">Getting the projector warmed up.</p>
      </main>
    );
  }

  if (hostToken === null || (rejoin.status === "error" && phase === null)) {
    const message =
      hostToken === null
        ? "No host key found on this device. Head back to your vault and hit Host This again."
        : (rejoin.error ?? "Couldn't connect to that room.");
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-violet px-5 py-10 text-paper">
        <div
          className="w-full max-w-lg rounded-3xl border-4 border-ink bg-paper p-6 text-center text-ink"
          style={{ boxShadow: "8px 8px 0px var(--ink)" }}
        >
          <div className="flex justify-center">
            <Badge tone="wrong" tilt={-2}>
              Room Hiccup
            </Badge>
          </div>
          <div className="mt-4 flex justify-center">
            <LottieSlot name="cross-wrong" size={70} />
          </div>
          <h1 className="mt-3 font-display text-3xl">Couldn&apos;t open that room.</h1>
          <p className="mt-2 font-bold text-ink/80">{message}</p>
          <div className="mt-6 flex justify-center">
            <Link href="/host/library">
              <Button variant="sun" size="md">
                <ArrowLeft className="h-5 w-5" strokeWidth={2.75} />
                Back to the Vault
              </Button>
            </Link>
          </div>
        </div>
      </main>
    );
  }

  if (phase === null) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-violet px-6 text-center text-paper">
        <LottieSlot name="loading-dots" size={78} />
        <h1 className="font-display text-3xl md:text-4xl">Syncing the lobby…</h1>
        <p className="font-bold text-paper/85">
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
      className="fixed top-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-2xl border-[3px] border-ink bg-wrong px-4 py-2.5 font-display text-sm tracking-wide text-paper"
      style={{ boxShadow: "5px 5px 0px var(--ink)" }}
    >
      <ShieldAlert className="h-5 w-5" strokeWidth={2.75} />
      Connection wobble — reconnecting the room…
    </motion.div>
  );
}
