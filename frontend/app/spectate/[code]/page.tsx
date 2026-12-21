import type { Metadata } from "next";
import { SpectatorRoomClient } from "@/components/spectator/SpectatorRoomClient";

export const metadata: Metadata = {
  title: "Spectating - QuizBlast",
};

export default async function SpectatePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <SpectatorRoomClient code={code} />;
}
