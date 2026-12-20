import type { Metadata } from "next";
import { QuizLibrary } from "@/components/host/QuizLibrary";

export const metadata: Metadata = {
  title: "Quiz Vault — QuizBlast",
};

export default function HostLibraryPage() {
  return <QuizLibrary />;
}
