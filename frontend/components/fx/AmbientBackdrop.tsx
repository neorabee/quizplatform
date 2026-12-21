/**
 * Hand-drawn doodle marks and soft colour washes floating behind every screen.
 * Uses cheap radial gradients + compositor transforms (no blur filters) so
 * gameplay timers stay buttery smooth even with several devices connected.
 */
function DoodleMarks() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1440 900"
      preserveAspectRatio="xMidYMid slice"
      className="absolute inset-0 h-full w-full opacity-[0.55]"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {/* Top-left sparkle */}
      <path
        d="M72 94c2-14 6-20 18-24-12-4-16-10-18-24-2 14-6 20-18 24 12 4 16 10 18 24Z"
        stroke="#ffe8b5"
        strokeWidth="2.4"
      />
      {/* Left wavy squiggle */}
      <path d="M34 342c20-16 38 12 58-4s38 12 58-4" stroke="#f472b6" strokeWidth="2.6" />
      {/* Right curly spiral */}
      <path
        d="M1352 208c-18-4-34 10-30 28 4 16 26 20 36 6 8-12-4-24-16-18-8 4-8 16 2 18"
        stroke="#67e8f9"
        strokeWidth="2.6"
      />
      {/* Right dotted trail */}
      <path
        d="M1250 520c30-26 62 18 92-10"
        stroke="#fde68a"
        strokeWidth="2.6"
        strokeDasharray="2 12"
      />
      {/* Bottom-left star */}
      <path
        d="M118 812l6 14 15 2-11 10 3 15-13-8-14 8 3-15-11-10 15-2 7-14Z"
        stroke="#a78bfa"
        strokeWidth="2.2"
      />
      {/* Bottom-right bolt */}
      <path d="M1308 706l-34 44h26l-14 42 46-56h-28l16-30" stroke="#fbbf24" strokeWidth="2.8" />
      {/* Tiny circle + cross marks */}
      <circle cx="220" cy="152" r="7" stroke="#f9a8d4" strokeWidth="2.4" />
      <path d="M1010 110l14 14m0-14l-14 14" stroke="#7dd3fc" strokeWidth="2.6" />
      <circle cx="1208" cy="812" r="5" stroke="#fef08a" strokeWidth="2.4" />
      <path d="M170 650c14-24 40-24 54 0" stroke="#86efac" strokeWidth="2.4" />
    </svg>
  );
}

export function AmbientBackdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <DoodleMarks />

      {/* Slow-drifting neon washes (compositor transform only) */}
      <div
        className="ambient-orb -top-[22vw] -left-[18vw] h-[56vw] w-[56vw]"
        style={{
          background:
            "radial-gradient(circle, rgba(139, 92, 246, 0.26) 0%, rgba(139, 92, 246, 0.08) 45%, transparent 70%)",
        }}
      />
      <div
        className="ambient-orb top-[2vh] -right-[20vw] h-[50vw] w-[50vw]"
        style={{
          background:
            "radial-gradient(circle, rgba(34, 211, 238, 0.2) 0%, rgba(34, 211, 238, 0.06) 45%, transparent 70%)",
          animationDuration: "31s",
          animationDirection: "reverse",
        }}
      />
      <div
        className="ambient-orb -bottom-[26vw] right-[2vw] h-[54vw] w-[54vw]"
        style={{
          background:
            "radial-gradient(circle, rgba(244, 114, 182, 0.18) 0%, rgba(244, 114, 182, 0.05) 45%, transparent 70%)",
          animationDuration: "34s",
        }}
      />

      {/* Soft vignette so foreground content stays crisp */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse at 50% 38%, transparent 42%, rgba(4, 3, 10, 0.5) 100%)",
        }}
      />
    </div>
  );
}
