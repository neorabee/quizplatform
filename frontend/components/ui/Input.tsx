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
          className="mb-2 block font-display text-base font-bold text-[#d9cdf3]"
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
            "min-h-13 w-full rounded-[1.2rem_1.5rem_1.25rem_1.6rem/1.4rem_1.15rem_1.6rem_1.3rem] border-2 border-[#a78bfa]/50 bg-[#140d2c]/85 px-4 py-3 text-lg font-bold text-[#ece4fb] shadow-[0_2px_0_rgba(3,2,8,0.5)] transition-all duration-200",
            "placeholder:font-semibold placeholder:text-[#b9a8db]/45",
            "focus:border-[#f472b6] focus:bg-[#1b1238] focus:shadow-[0_2px_0_rgba(3,2,8,0.5)] focus:outline-none",
            error && "border-[#fb7185] bg-[#2a1020]/90 shadow-[0_2px_0_rgba(3,2,8,0.5)]",
            className,
          )}
          aria-invalid={error ? true : undefined}
          {...props}
        />
      </motion.div>
      {error ? (
        <p role="alert" className="mt-2 font-display text-sm font-bold text-[#fda4af]">
          {error}
        </p>
      ) : null}
    </div>
  );
});
