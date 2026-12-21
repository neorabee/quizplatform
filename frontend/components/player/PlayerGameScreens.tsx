"use client";

import { CountdownScreen } from "@/components/game/CountdownScreen";
import { useRoomStore } from "@/lib/store";
import { PlayerLeaderboardScreen } from "./PlayerLeaderboardScreen";
import { PlayerPodiumScreen } from "./PlayerPodiumScreen";
import { PlayerQuestionScreen } from "./PlayerQuestionScreen";
import { PlayerResultScreen } from "./PlayerResultScreen";

export function PlayerGameScreens({ offsetMs, code }: { offsetMs: number; code: string }) {
  const phase = useRoomStore((s) => s.phase);

  switch (phase) {
    case "COUNTDOWN":
      return <CountdownScreen variant="player" offsetMs={offsetMs} />;
    case "QUESTION_ACTIVE":
      return <PlayerQuestionScreen offsetMs={offsetMs} />;
    case "QUESTION_RESULT":
      return <PlayerResultScreen />;
    case "LEADERBOARD":
      return <PlayerLeaderboardScreen />;
    case "PODIUM":
    case "ENDED":
      return <PlayerPodiumScreen code={code} />;
    default:
      return null;
  }
}
