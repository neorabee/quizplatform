import type { Metadata } from "next";
import { PlayerRoomClient } from "@/components/player/PlayerRoomClient";

export const metadata: Metadata = {
  title: "Playing — QuizBlast",
};

export default async function PlayPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <PlayerRoomClient code={code} />;
}
