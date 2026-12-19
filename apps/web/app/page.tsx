import { APP_NAME } from "@quizblast/shared";

export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-start justify-center p-8 md:p-16">
      <div
        className=" -rotate-1 border-4 border-ink bg-sun px-6 py-4"
        style={{ boxShadow: "6px 6px 0 var(--ink)" }}
      >
        <p className="text-sm font-bold tracking-widest uppercase">Stage Ready</p>
        <h1 className="mt-1 text-4xl font-black tracking-tight md:text-6xl">{APP_NAME}</h1>
      </div>
    </main>
  );
}
