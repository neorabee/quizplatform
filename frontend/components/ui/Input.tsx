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
          className="mb-2 block font-display text-base font-bold text-[#f3e9d6]"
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
          className={cn("dojo-input text-lg font-bold", className)}
          aria-invalid={error ? true : undefined}
          {...props}
        />
      </motion.div>
      {error ? (
        <p role="alert" className="mt-2 font-display text-sm font-bold text-[#f0b4a8]">
          {error}
        </p>
      ) : null}
    </div>
  );
});
