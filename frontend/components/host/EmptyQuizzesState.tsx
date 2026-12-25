"use client";

import { useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { AnswerShapeIcon } from "@/components/fx/FloatingShapes";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

const SHAPE_CHIPS = [
  { shape: "triangle" as const, color: "bg-[#26102a]/90 text-[#ece4fb]", rot: "-rotate-6" },
  { shape: "diamond" as const, color: "bg-[#101a33]/90 text-[#ece4fb]", rot: "rotate-3" },
  { shape: "circle" as const, color: "bg-[#2a0f1e]/90 text-[#ece4fb]", rot: "-rotate-3" },
  { shape: "square" as const, color: "bg-[#101a33]/90 text-[#ece4fb]", rot: "rotate-6" },
];

export function EmptyQuizzesState() {
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <div className="mx-auto max-w-2xl">
      <div className="paper-card relative rotate-[-0.6deg] p-6 text-center md:p-10">
        <span aria-hidden="true" className="tape -top-3 left-1/2 -ml-10 !w-20 !bg-[#26102a]/90" />
        <Badge tone="hot-pink" tilt={-2}>
          Crate status: empty-ish
        </Badge>

        <div className="mt-5 flex min-h-40 items-center justify-center">
          {!imageFailed ? (
            <img
              src="/assets/img/empty-quizzes.svg"
              alt="An empty quiz crate waiting to be filled"
              className="mx-auto h-44 w-auto max-w-full object-contain"
              onError={() => setImageFailed(true)}
            />
          ) : (
            <div className="flex items-center justify-center gap-3" aria-hidden="true">
              {SHAPE_CHIPS.map((item) => (
                <div
                  key={item.shape}
                  className={`flex h-16 w-16 items-center justify-center rounded-[1.1rem_1.4rem_1.05rem_1.45rem/1.35rem_1.05rem_1.45rem_1.15rem] border-2 border-[#8b5cf6]/60 shadow-[0_2px_0_rgba(3,2,8,0.5)] ${item.color} ${item.rot}`}
                >
                  <AnswerShapeIcon shape={item.shape} className="h-8 w-8" />
                </div>
              ))}
            </div>
          )}
        </div>

        <h2 className="mt-4 font-display text-4xl font-extrabold text-[#e6dcfb] md:text-5xl">
          Nothing in the crate yet.
        </h2>
        <p className="mx-auto mt-2 max-w-md font-sans text-base font-bold text-[#e6dcfb]/80">
          Build your first quiz, punch in a 6-digit room code on the screen, and watch the room
          scramble for points.
        </p>

        <div className="mt-6 flex justify-center">
          <Link href="/host/new">
            <Button variant="sun" size="lg">
              <Plus className="h-6 w-6" strokeWidth={3} />
              Build Your First Quiz
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
