import { cn } from "@/lib/cn";

export type BubbleTone = "violet" | "cyan" | "pink" | "sunset";

export function bubbleToneFor(index: number): BubbleTone {
  const tones: BubbleTone[] = ["violet", "cyan", "pink", "sunset"];
  return tones[Math.abs(index) % tones.length]!;
}

export function QuestionBubble({
  children,
  tone = "violet",
  tail = "left",
  compact = false,
  className,
}: {
  children: React.ReactNode;
  tone?: BubbleTone;
  tail?: "left" | "right";
  compact?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "speech-bubble mb-7",
        `bubble-${tone}`,
        compact
          ? "px-5 pt-4 pb-5 md:px-7 md:pt-5 md:pb-6"
          : "px-6 pt-6 pb-7 md:px-10 md:pt-7 md:pb-8",
        className,
      )}
    >
      {children}
      <svg
        aria-hidden="true"
        viewBox="0 0 60 44"
        className={cn("bubble-tail", tail === "right" && "left-auto right-10 -scale-x-100")}
      >
        <path d="M2 0H58L22 41Z" fill="var(--bubble-tail)" />
        <path
          d="M5 8L22 41L55 8"
          fill="none"
          stroke="var(--bubble-stroke)"
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}
