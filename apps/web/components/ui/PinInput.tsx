"use client";

import { useRef } from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/cn";
import { SPRING_BOUNCY, useReducedMotionPreference } from "@/lib/motion";
import { sound } from "@/lib/sound";

export interface PinInputProps {
  value: string;
  onChange: (next: string) => void;
  onComplete?: (pin: string) => void;
  error?: boolean;
  errorKey?: number;
  disabled?: boolean;
  length?: number;
}

export function PinInput({
  value,
  onChange,
  onComplete,
  error = false,
  errorKey = 0,
  disabled = false,
  length = 6,
}: PinInputProps) {
  const reduced = useReducedMotionPreference();
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length }, (_, idx) => value[idx] ?? "");

  const focusSlot = (idx: number) => {
    const clamped = Math.max(0, Math.min(length - 1, idx));
    refs.current[clamped]?.focus();
    refs.current[clamped]?.select();
  };

  const updateDigits = (nextRaw: string, focusAfter?: number) => {
    const cleaned = nextRaw.replace(/\D/g, "").slice(0, length);
    if (cleaned.length > value.length) {
      sound.play("countdown-tick", 0.45);
    }
    onChange(cleaned);
    if (focusAfter !== undefined) {
      focusSlot(focusAfter);
    }
    if (cleaned.length === length && onComplete) {
      onComplete(cleaned);
    }
  };

  const handleDigitInput = (idx: number, raw: string) => {
    const onlyDigits = raw.replace(/\D/g, "");
    if (!onlyDigits) {
      const nextArr = [...digits];
      nextArr[idx] = "";
      onChange(nextArr.join(""));
      return;
    }

    if (onlyDigits.length > 1) {
      const merged = (value.slice(0, idx) + onlyDigits).slice(0, length);
      updateDigits(merged, Math.min(length - 1, idx + onlyDigits.length));
      return;
    }

    const nextArr = [...digits];
    nextArr[idx] = onlyDigits;
    const nextPin = nextArr.join("");
    sound.play("countdown-tick", 0.45);
    onChange(nextPin);

    if (idx < length - 1) {
      focusSlot(idx + 1);
    }
    if (nextPin.length === length && !nextArr.includes("") && onComplete) {
      onComplete(nextPin);
    }
  };

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace") {
      e.preventDefault();
      const nextArr = [...digits];
      if (nextArr[idx]) {
        nextArr[idx] = "";
        onChange(nextArr.join(""));
      } else if (idx > 0) {
        nextArr[idx - 1] = "";
        onChange(nextArr.join(""));
        focusSlot(idx - 1);
      }
    } else if (e.key === "ArrowLeft" && idx > 0) {
      e.preventDefault();
      focusSlot(idx - 1);
    } else if (e.key === "ArrowRight" && idx < length - 1) {
      e.preventDefault();
      focusSlot(idx + 1);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, length);
    if (!pasted) return;
    updateDigits(pasted, Math.min(length - 1, pasted.length));
  };

  return (
    <motion.div
      key={errorKey}
      animate={
        error && !reduced
          ? {
              x: [0, -14, 14, -10, 10, -5, 5, 0],
            }
          : { x: 0 }
      }
      transition={{ duration: 0.4 }}
      className="flex flex-wrap items-center justify-center gap-2 sm:gap-3"
      role="group"
      aria-label="6-digit room PIN"
    >
      {digits.map((digit, idx) => {
        const hasDigit = digit !== "";
        return (
          <div key={idx} className={cn("flex items-center", idx === 2 && "mr-2 sm:mr-4")}>
            <motion.div
              key={`${idx}-${digit}`}
              initial={
                hasDigit && !reduced
                  ? { scale: 1.28, y: -10, rotate: idx % 2 === 0 ? -4 : 4 }
                  : false
              }
              animate={{ scale: 1, y: 0, rotate: 0 }}
              transition={SPRING_BOUNCY}
            >
              <input
                ref={(el) => {
                  refs.current[idx] = el;
                }}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="one-time-code"
                maxLength={6}
                disabled={disabled}
                value={digit}
                aria-label={`PIN digit ${idx + 1}`}
                onChange={(e) => handleDigitInput(idx, e.target.value)}
                onKeyDown={(e) => handleKeyDown(idx, e)}
                onPaste={handlePaste}
                onFocus={(e) => e.currentTarget.select()}
                style={{ boxShadow: "5px 5px 0px var(--ink)" }}
                className={cn(
                  "h-15 w-12 rounded-xl border-4 border-ink text-center font-mono text-2xl font-bold text-ink transition-colors sm:h-20 sm:w-16 sm:text-4xl",
                  "focus:bg-sun focus:outline-3 focus:outline-offset-2 focus:outline-ink",
                  error
                    ? "bg-wrong text-paper"
                    : hasDigit
                      ? "bg-lime text-ink"
                      : "bg-paper text-ink",
                  disabled && "cursor-not-allowed opacity-60",
                )}
              />
            </motion.div>
          </div>
        );
      })}
    </motion.div>
  );
}
