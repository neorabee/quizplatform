import { Suspense } from "react";
import type { Metadata } from "next";
import { QuizCreator } from "@/components/host/QuizCreator";

export const metadata: Metadata = {
  title: "Quiz Builder - QuizMeUp",
};

export default function NewQuizPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-paper p-8">
          <p className="font-display text-2xl">Loading the builder…</p>
        </div>
      }
    >
      <QuizCreator />
    </Suspense>
  );
}
