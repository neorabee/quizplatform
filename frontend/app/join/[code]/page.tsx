import type { Metadata } from "next";
import { JoinRoomClient } from "@/components/join/JoinRoomClient";

export const metadata: Metadata = {
  title: "Join Room - QuizMeUp",
};

export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <JoinRoomClient code={code} />;
}
