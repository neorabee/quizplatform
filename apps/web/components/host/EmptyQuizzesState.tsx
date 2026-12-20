"use client";

import { useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { AnswerShapeIcon } from "@/components/fx/FloatingShapes";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

const SHAPE_CHIPS = [
  { shape: "triangle" as const, color: "bg-hot-pink text-paper", rot: "-rotate-6" },
  { shape: "diamond" as const, color: "bg-sky text-ink", rot: "rotate-3" },
  { shape: "circle" as const, color: "bg-sun text-ink", rot: "-rotate-3" },
  { shape: "square" as const, color: "bg-lime text-ink", rot: "rotate-6" },
];

export function EmptyQuizzesState() {
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <div className="mx-auto max-w-2xl">
      <div
        className="rounded-3xl border-4 border-ink bg-paper p-6 text-center md:p-10"
        style={{ boxShadow: "8px 8px 0px var(--ink)" }}
      >
        <Badge tone="hot-pink" tilt={-2}>
          VAULT STATUS: EMPTY-ISH
        </Badge>

        <div className="mt-5 flex min-h-40 items-center justify-center">
          {!imageFailed ? (
            <img
              src="/assets/img/empty-quizzes.svg"
              alt="An empty quiz vault waiting to be filled"
              className="mx-auto h-44 w-auto max-w-full object-contain"
              onError={() => setImageFailed(true)}
            />
          ) : (
            <div className="flex items-center justify-center gap-3" aria-hidden="true">
              {SHAPE_CHIPS.map((item) => (
                <div
                  key={item.shape}
                  className={`flex h-16 w-16 items-center justify-center rounded-2xl border-[3.5px] border-ink ${item.color} ${item.rot}`}
                  style={{ boxShadow: "4px 4px 0px var(--ink)" }}
                >
                  <AnswerShapeIcon shape={item.shape} className="h-8 w-8" />
                </div>
              ))}
            </div>
          )}
        </div>

        <h2 className="mt-4 font-display text-3xl md:text-4xl">Nothing in the vault yet.</h2>
        <p className="mx-auto mt-2 max-w-md text-base font-bold text-ink/80">
          Forge your first quiz, slam a 6-digit room code on the screen, and watch the room scramble
          for points.
        </p>

        <div className="mt-6 flex justify-center">
          <Link href="/host/new">
            <Button variant="sun" size="lg">
              <Plus className="h-6 w-6" strokeWidth={3} />
              Forge Your First Quiz
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
