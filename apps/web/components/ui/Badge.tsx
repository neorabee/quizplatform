import { cn } from "@/lib/cn";

export type BadgeTone =
  | "sun"
  | "hot-pink"
  | "lime"
  | "sky"
  | "violet"
  | "tangerine"
  | "paper"
  | "correct"
  | "wrong"
  | "ink";

const BADGE_TONES: Record<BadgeTone, string> = {
  sun: "bg-sun text-ink",
  "hot-pink": "bg-hot-pink text-paper",
  lime: "bg-lime text-ink",
  sky: "bg-sky text-ink",
  violet: "bg-violet text-paper",
  tangerine: "bg-tangerine text-ink",
  paper: "bg-paper text-ink",
  correct: "bg-correct text-ink",
  wrong: "bg-wrong text-paper",
  ink: "bg-ink text-paper border-paper",
};

export function Badge({
  tone = "sun",
  pill = true,
  tilt = 0,
  className,
  children,
}: {
  tone?: BadgeTone;
  pill?: boolean;
  tilt?: -2 | -1 | 0 | 1 | 2;
  className?: string;
  children: React.ReactNode;
}) {
  const tiltClass =
    tilt === -2
      ? "-rotate-2"
      : tilt === -1
        ? "-rotate-1"
        : tilt === 1
          ? "rotate-1"
          : tilt === 2
            ? "rotate-2"
            : "";

  return (
    <span
      style={{ boxShadow: "3px 3px 0px var(--ink)" }}
      className={cn(
        "inline-flex items-center gap-1.5 border-[3px] border-ink px-3 py-1 text-xs font-extrabold tracking-wider uppercase",
        pill ? "rounded-full" : "rounded-none",
        BADGE_TONES[tone],
        tiltClass,
        className,
      )}
    >
      {children}
    </span>
  );
}
