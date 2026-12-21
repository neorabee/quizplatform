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
  sun: "border-[#2b1947] bg-[#fde047] text-[#2a1637]",
  "hot-pink": "border-[#2b1947] bg-[#ff8fc4] text-[#34102a]",
  lime: "border-[#2b1947] bg-[#bef264] text-[#17301c]",
  sky: "border-[#2b1947] bg-[#7dd3fc] text-[#0c2a44]",
  violet: "border-[#2b1947] bg-[#c4b5fd] text-[#2b1a56]",
  tangerine: "border-[#2b1947] bg-[#fdba74] text-[#3d1a0d]",
  paper: "border-[#2b1947] bg-[#fff4dc] text-[#2b1947]",
  correct: "border-[#2b1947] bg-[#6ee7b7] text-[#052e22]",
  wrong: "border-[#2b1947] bg-[#fda4af] text-[#3d0a1c]",
  ink: "border-[#fff4dc]/70 bg-[#24143f] text-[#fff4dc]",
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
        "badge-sticker inline-flex items-center gap-1.5 border-2 px-3 py-1 font-display text-[13px] leading-none font-extrabold shadow-[3px_3px_0_rgba(10,4,22,0.45)]",
        BADGE_TONES[tone],
        tiltClass,
        className,
      )}
    >
      {children}
    </span>
  );
}
