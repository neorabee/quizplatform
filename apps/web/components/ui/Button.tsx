"use client";

import { forwardRef } from "react";
import { motion, type HTMLMotionProps } from "motion/react";
import { cn } from "@/lib/cn";
import { SPRING_SNAPPY, useReducedMotionPreference } from "@/lib/motion";

export type ButtonVariant =
  "primary" | "sun" | "lime" | "sky" | "violet" | "tangerine" | "paper" | "danger";

export type ButtonSize = "sm" | "md" | "lg" | "xl";

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: "bg-hot-pink text-paper",
  sun: "bg-sun text-ink",
  lime: "bg-lime text-ink",
  sky: "bg-sky text-ink",
  violet: "bg-violet text-paper",
  tangerine: "bg-tangerine text-ink",
  paper: "bg-paper text-ink",
  danger: "bg-wrong text-paper",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "min-h-11 px-4 py-2 text-sm rounded-none",
  md: "min-h-12 px-5 py-2.5 text-base rounded-xl",
  lg: "min-h-14 px-7 py-3.5 text-lg rounded-xl",
  xl: "min-h-16 px-9 py-4 text-xl md:text-2xl rounded-2xl",
};

export interface ButtonProps extends Omit<HTMLMotionProps<"button">, "ref"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  pill?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", size = "md", pill = false, className, disabled, children, ...props },
  ref,
) {
  const reduced = useReducedMotionPreference();

  return (
    <motion.button
      ref={ref}
      type={props.type ?? "button"}
      disabled={disabled}
      whileHover={
        disabled || reduced
          ? undefined
          : {
              scale: 1.025,
              y: -1,
            }
      }
      whileTap={
        disabled
          ? undefined
          : reduced
            ? { opacity: 0.88 }
            : {
                x: 4,
                y: 4,
                boxShadow: "2px 2px 0px var(--ink)",
              }
      }
      transition={SPRING_SNAPPY}
      style={{
        boxShadow: disabled ? "2px 2px 0px var(--ink)" : "6px 6px 0px var(--ink)",
      }}
      className={cn(
        "inline-flex cursor-pointer select-none items-center justify-center gap-2.5 border-[3.5px] border-ink font-display tracking-wide uppercase transition-colors",
        "focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-ink",
        "disabled:cursor-not-allowed disabled:opacity-55",
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        pill && "rounded-full",
        className,
      )}
      {...props}
    >
      {children}
    </motion.button>
  );
});
