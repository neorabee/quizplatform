"use client";

import { CountdownScreen } from "@/components/game/CountdownScreen";
import { useRoomStore } from "@/lib/store";
import { HostLeaderboardScreen } from "./HostLeaderboardScreen";
import { HostPodiumScreen } from "./HostPodiumScreen";
import { HostQuestionScreen } from "./HostQuestionScreen";
import { HostResultScreen } from "./HostResultScreen";

export function HostGameScreens({ offsetMs }: { offsetMs: number }) {
  const phase = useRoomStore((s) => s.phase);

  switch (phase) {
    case "COUNTDOWN":
      return <CountdownScreen variant="host" offsetMs={offsetMs} />;
    case "QUESTION_ACTIVE":
      return <HostQuestionScreen offsetMs={offsetMs} />;
    case "QUESTION_RESULT":
      return <HostResultScreen />;
    case "LEADERBOARD":
      return <HostLeaderboardScreen />;
    case "PODIUM":
    case "ENDED":
      return <HostPodiumScreen />;
    default:
      return null;
  }
}
