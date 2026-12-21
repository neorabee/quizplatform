export function DojoBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-20 overflow-hidden bg-[#0a0807]"
    >
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(110% 85% at 18% 0%, rgba(201,47,34,0.13) 0%, transparent 42%), radial-gradient(90% 80% at 92% 100%, rgba(199,160,84,0.07) 0%, transparent 46%), linear-gradient(180deg, #0d0a07 0%, #090706 100%)",
        }}
      />

      <svg
        className="absolute top-1/2 -right-48 h-[135vh] w-[88vw] -translate-y-1/2 opacity-[0.12]"
        viewBox="0 0 900 900"
        fill="none"
      >
        <path d="M760 -40C620 170 470 430 170 820C420 500 650 250 840 90Z" fill="#c92f22" />
        <path
          d="M620 20C430 250 310 470 40 860C300 620 520 370 710 120Z"
          fill="#c92f22"
          opacity="0.5"
        />
      </svg>

      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse at 48% 42%, transparent 36%, rgba(4, 3, 2, 0.62) 100%)",
        }}
      />
    </div>
  );
}
