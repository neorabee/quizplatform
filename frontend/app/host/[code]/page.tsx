import type { Metadata } from "next";
import { HostRoomClient } from "@/components/host/HostRoomClient";

export const metadata: Metadata = {
  title: "Host Room - QuizBlast",
};

export default async function HostRoomPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <HostRoomClient code={code} />;
}
