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
  sun: "border-[#a78bfa] bg-[#1b1238] text-[#ede4ff]",
  "hot-pink": "border-[#ff6fae] bg-[#26102a] text-[#ffe4f1]",
  lime: "border-[#60a5fa] bg-[#101a33] text-[#e2efff]",
  sky: "border-[#60a5fa] bg-[#101a33] text-[#e2efff]",
  violet: "border-[#a78bfa] bg-[#1b1238] text-[#ede4ff]",
  tangerine: "border-[#fb7185] bg-[#2a0f1e] text-[#ffe1e8]",
  paper: "border-[#b9a3f0]/70 bg-[#171030] text-[#ece4fb]",
  correct: "border-[#60a5fa] bg-[#12213f] text-[#e3edff]",
  wrong: "border-[#fb7185] bg-[#2a0d1e] text-[#ffe1e8]",
  ink: "border-[#b9a3f0]/60 bg-[#171030] text-[#ece4fb]",
};

export function Badge({
  tone = "sun",
  pill: _pill = true,
  tilt = 0,
  className,
  children,
}: {
  tone?: BadgeTone;
  pill?: boolean;
  tilt?: -3 | -2 | -1 | 0 | 1 | 2 | 3;
  className?: string;
  children?: React.ReactNode;
}) {
  const tiltClass =
    tilt === -3
      ? "-rotate-3"
      : tilt === -2
        ? "-rotate-2"
        : tilt === -1
          ? "-rotate-1"
          : tilt === 1
            ? "rotate-1"
            : tilt === 2
              ? "rotate-2"
              : tilt === 3
                ? "rotate-3"
                : "";

  return (
    <span
      className={cn(
        "badge-sticker inline-flex items-center gap-1.5 border-2 px-3 py-1 font-display text-[13px] leading-none font-extrabold shadow-[0_2px_0_rgba(3,2,8,0.5)]",
        BADGE_TONES[tone],
        tiltClass,
        className,
      )}
    >
      {children}
    </span>
  );
}
