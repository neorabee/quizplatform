"use client";

import { forwardRef } from "react";
import { motion, type HTMLMotionProps } from "motion/react";
import { cn } from "@/lib/cn";
import { SPRING_SNAPPY, useReducedMotionPreference } from "@/lib/motion";

export type ButtonVariant =
  "primary" | "sun" | "lime" | "sky" | "violet" | "tangerine" | "paper" | "danger";

export type ButtonSize = "sm" | "md" | "lg" | "xl";

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: "btn-primary",
  sun: "btn-sun",
  lime: "btn-lime",
  sky: "btn-sky",
  violet: "btn-violet",
  tangerine: "btn-tangerine",
  paper: "btn-paper",
  danger: "btn-danger",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "min-h-11 px-4 py-2 text-sm",
  md: "min-h-12 px-5 py-2.5 text-base",
  lg: "min-h-14 px-7 py-3.5 text-lg",
  xl: "min-h-16 px-9 py-4 text-xl md:text-2xl",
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
              scale: 1.03,
              y: -2,
              rotate: -0.8,
            }
      }
      whileTap={
        disabled
          ? undefined
          : reduced
            ? { opacity: 0.85 }
            : {
                scale: 0.96,
                y: 1,
                rotate: 0,
              }
      }
      transition={SPRING_SNAPPY}
      className={cn(
        "btn-glow inline-flex cursor-pointer select-none items-center justify-center gap-2.5 font-display font-extrabold",
        "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-200",
        "disabled:cursor-not-allowed disabled:opacity-45 disabled:saturate-50",
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        pill && "btn-pill",
        className,
      )}
      {...props}
    >
      {children}
    </motion.button>
  );
});
