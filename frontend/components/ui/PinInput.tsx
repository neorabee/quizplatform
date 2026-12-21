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
              x: [0, -8, 7, -5, 4, 0],
            }
          : { x: 0 }
      }
      transition={{ duration: 0.28 }}
      className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2.5"
      role="group"
      aria-label="6-digit room PIN"
    >
      {digits.map((digit, idx) => {
        const hasDigit = digit !== "";
        return (
          <div key={idx} className={cn("flex items-center", idx === 2 && "mr-1.5 sm:mr-4")}>
            <motion.div initial={false} animate={{ scale: 1, y: 0 }} transition={SPRING_BOUNCY}>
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
                data-filled={hasDigit ? "true" : "false"}
                data-error={error ? "true" : "false"}
                aria-label={`PIN digit ${idx + 1}`}
                onChange={(e) => handleDigitInput(idx, e.target.value)}
                onKeyDown={(e) => handleKeyDown(idx, e)}
                onPaste={handlePaste}
                onFocus={(e) => e.currentTarget.select()}
                className={cn(
                  "dojo-pin-field text-center font-mono text-2xl font-bold sm:text-4xl",
                  "disabled:cursor-not-allowed disabled:opacity-45",
                )}
              />
            </motion.div>
          </div>
        );
      })}
    </motion.div>
  );
}
