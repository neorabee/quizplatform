/**
 * Soft colour washes floating behind every screen. Uses cheap radial gradients
 * (compositor transforms only, no blur filters) so gameplay timers stay smooth.
 */
export function AmbientBackdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      {/* Slow-drifting neon washes (compositor transform only) */}
      <div
        className="ambient-orb -top-[22vw] -left-[18vw] h-[56vw] w-[56vw]"
        style={{
          background:
            "radial-gradient(circle, rgba(139, 92, 246, 0.18) 0%, rgba(139, 92, 246, 0.05) 45%, transparent 70%)",
        }}
      />
      <div
        className="ambient-orb top-[2vh] -right-[20vw] h-[50vw] w-[50vw]"
        style={{
          background:
            "radial-gradient(circle, rgba(34, 211, 238, 0.14) 0%, rgba(34, 211, 238, 0.04) 45%, transparent 70%)",
          animationDuration: "31s",
          animationDirection: "reverse",
        }}
      />
      <div
        className="ambient-orb -bottom-[26vw] right-[2vw] h-[54vw] w-[54vw]"
        style={{
          background:
            "radial-gradient(circle, rgba(244, 114, 182, 0.12) 0%, rgba(244, 114, 182, 0.03) 45%, transparent 70%)",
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
