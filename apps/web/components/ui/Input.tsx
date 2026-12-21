"use client";

import { forwardRef } from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/cn";
import { useReducedMotionPreference } from "@/lib/motion";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  shakeKey?: number;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, error, shakeKey = 0, className, id, ...props },
  ref,
) {
  const reduced = useReducedMotionPreference();
  const inputId = id ?? (label ? `input-${label.toLowerCase().replace(/\s+/g, "-")}` : undefined);

  return (
    <div className="w-full">
      {label ? (
        <label
          htmlFor={inputId}
          className="mb-2 block font-display text-base font-bold text-amber-50/90"
        >
          {label}
        </label>
      ) : null}
      <motion.div
        key={shakeKey}
        animate={
          error && !reduced
            ? {
                x: [0, -8, 8, -6, 6, -3, 3, 0],
              }
            : { x: 0 }
        }
        transition={{ duration: 0.36 }}
      >
        <input
          ref={ref}
          id={inputId}
          className={cn(
            "min-h-13 w-full rounded-[1.2rem_1.5rem_1.25rem_1.6rem/1.4rem_1.15rem_1.6rem_1.3rem] border-2 border-[#fff4dc]/45 bg-[#1b123c]/80 px-4 py-3 text-lg font-bold text-[#fff7e8] shadow-[0_4px_0_rgba(10,4,22,0.35)] transition-all duration-200",
            "placeholder:font-semibold placeholder:text-[#fff4dc]/40",
            "focus:border-[#fde047] focus:bg-[#23164a]/90 focus:shadow-[0_4px_0_rgba(10,4,22,0.35),0_0_0_4px_rgba(253,224,71,0.22)] focus:outline-none",
            error &&
              "border-[#fda4af] bg-[#3a1230]/85 shadow-[0_4px_0_rgba(10,4,22,0.35),0_0_0_4px_rgba(251,113,133,0.2)]",
            className,
          )}
          aria-invalid={error ? true : undefined}
          {...props}
        />
      </motion.div>
      {error ? (
        <p role="alert" className="mt-2 font-display text-sm font-bold text-rose-200">
          {error}
        </p>
      ) : null}
    </div>
  );
});
