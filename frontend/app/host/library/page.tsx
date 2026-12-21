import type { Metadata } from "next";
import { QuizLibrary } from "@/components/host/QuizLibrary";

export const metadata: Metadata = {
  title: "Quiz Crate - QuizMeUp",
};

export default function HostLibraryPage() {
  return <QuizLibrary />;
}
