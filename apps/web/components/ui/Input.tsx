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
          className="mb-1.5 block font-display text-sm tracking-wider text-ink uppercase"
        >
          {label}
        </label>
      ) : null}
      <motion.div
        key={shakeKey}
        animate={
          error && !reduced
            ? {
                x: [0, -10, 10, -7, 7, -3, 3, 0],
              }
            : { x: 0 }
        }
        transition={{ duration: 0.36 }}
      >
        <input
          ref={ref}
          id={inputId}
          style={{ boxShadow: "5px 5px 0px var(--ink)" }}
          className={cn(
            "min-h-13 w-full rounded-xl border-[3.5px] border-ink bg-paper px-4 py-3 text-lg font-bold text-ink placeholder:font-medium placeholder:text-ink/45",
            "focus:bg-white focus:outline-3 focus:outline-offset-2 focus:outline-violet",
            error && "border-ink bg-wrong/15",
            className,
          )}
          aria-invalid={error ? true : undefined}
          {...props}
        />
      </motion.div>
      {error ? (
        <p role="alert" className="mt-2 text-sm font-extrabold text-wrong">
          {error}
        </p>
      ) : null}
    </div>
  );
});
