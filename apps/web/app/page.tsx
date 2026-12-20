import Link from "next/link";
import { APP_NAME } from "@quizblast/shared";
import { FloatingShapes } from "@/components/fx/FloatingShapes";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

export default function HomePage() {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-paper px-5 py-12">
      <FloatingShapes />

      <section className="relative z-10 mx-auto w-full max-w-3xl text-center">
        <Badge tone="hot-pink" tilt={-2}>
          Live Party Quiz
        </Badge>

        <h1 className="mt-4 font-display text-6xl leading-[0.95] tracking-tight text-ink sm:text-7xl md:text-8xl">
          {APP_NAME}
        </h1>

        <p className="mx-auto mt-4 max-w-xl text-lg font-bold text-ink/80 md:text-xl">
          Got a code? Slam it in. Hosts forge quizzes, players race the clock, and the leaderboard
          never sits still.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
          <Link href="/host/library">
            <Button variant="primary" size="lg" pill>
              Host a Quiz
            </Button>
          </Link>
          <Link href="/host/new">
            <Button variant="sun" size="lg">
              Forge a Quiz
            </Button>
          </Link>
        </div>
      </section>
    </main>
  );
}
