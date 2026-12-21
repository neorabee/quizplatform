import type { Metadata } from "next";
import { HistoryClient } from "@/components/history/HistoryClient";

export const metadata: Metadata = {
  title: "Game History - QuizBlast",
};

export default function HistoryPage() {
  return <HistoryClient />;
}
