import { Suspense } from "react";
import type { Metadata } from "next";
import { LoginClient } from "@/components/auth/LoginClient";

export const metadata: Metadata = {
  title: "Sign In - QuizBlast",
  description: "Pick a username to track your quizzes and hosted game history.",
};

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center px-4">
          <p role="status" className="font-display text-2xl font-extrabold text-[#fff4dc]">
            Loading sign in…
          </p>
        </main>
      }
    >
      <LoginClient />
    </Suspense>
  );
}
