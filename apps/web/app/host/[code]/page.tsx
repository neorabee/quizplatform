import type { Metadata } from "next";
import { HostRoomHandoff } from "@/components/host/HostRoomHandoff";

export const metadata: Metadata = {
  title: "Host Room — QuizBlast",
};

export default async function HostRoomPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <HostRoomHandoff code={code} />;
}
