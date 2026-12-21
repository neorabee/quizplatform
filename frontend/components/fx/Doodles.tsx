import { cn } from "@/lib/cn";

export function Squiggle({
  className,
  color = "currentColor",
}: {
  className?: string;
  color?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 180 14"
      preserveAspectRatio="none"
      className={cn("h-3 w-full", className)}
      fill="none"
    >
      <path
        d="M3 9c14-9 26 4 40-2s26-8 40-2 26 8 40 2 34-6 54 2"
        stroke={color}
        strokeWidth="4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Sparkle({
  className,
  color = "currentColor",
}: {
  className?: string;
  color?: string;
}) {
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" className={cn("h-5 w-5", className)} fill="none">
      <path
        d="M16 2c1.8 8.4 5.6 12.2 14 14-8.4 1.8-12.2 5.6-14 14-1.8-8.4-5.6-12.2-14-14 8.4-1.8 12.2-5.6 14-14Z"
        fill={color}
      />
    </svg>
  );
}

export function Bolt({
  className,
  color = "currentColor",
}: {
  className?: string;
  color?: string;
}) {
  return (
    <svg aria-hidden="true" viewBox="0 0 28 36" className={cn("h-6 w-5", className)} fill="none">
      <path
        d="M17 2 4 20h9l-3 14 14-20h-9l2-12Z"
        fill={color}
        stroke="#24143f"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ArrowScribble({
  className,
  color = "currentColor",
}: {
  className?: string;
  color?: string;
}) {
  return (
    <svg aria-hidden="true" viewBox="0 0 90 60" className={cn("h-12 w-16", className)} fill="none">
      <path
        d="M6 8c24 2 48 16 62 42"
        stroke={color}
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray="1 11"
      />
      <path
        d="M52 42l16 10 8-18"
        stroke={color}
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Starburst({
  className,
  color = "currentColor",
  children,
}: {
  className?: string;
  color?: string;
  children?: React.ReactNode;
}) {
  return (
    <span className={cn("relative inline-flex items-center justify-center", className)}>
      <svg
        aria-hidden="true"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full"
      >
        <path
          d="M50 2l9 16 17-8 2 19 19 3-10 16 13 14-19 6 2 20-19-5-11 16-12-16-18 7-1-20-19-7 14-13-9-17 19-1 4-19 16 10 9-16Z"
          fill={color}
          stroke="#24143f"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      </svg>
      <span className="relative z-10">{children}</span>
    </span>
  );
}
