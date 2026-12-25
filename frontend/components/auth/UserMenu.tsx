"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogIn, LogOut, ShieldCheck, UserRound } from "lucide-react";
import { useAuth } from "./AuthProvider";

export function UserMenu({ className }: { className?: string }) {
  const { user, checking, signOut } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  const pillClass =
    "inline-flex min-h-11 items-center gap-2 rounded-[1rem_1.3rem_0.95rem_1.35rem/1.25rem_0.9rem_1.35rem_1rem] border-2 border-[#fff4dc]/65 bg-[#1a1238]/85 px-3.5 py-1.5 font-display text-sm font-extrabold text-[#fff4dc] shadow-[2px_3px_0_rgba(10,4,22,0.4)]";

  if (checking) {
    return (
      <span
        aria-hidden="true"
        className={`${pillClass} min-w-24 justify-center border-solid opacity-60`}
      >
        …
      </span>
    );
  }

  if (!user) {
    const next = pathname && pathname !== "/login" ? pathname : "/";
    return (
      <Link
        href={`/login?next=${encodeURIComponent(next)}`}
        className={`${pillClass} transition-transform hover:-translate-y-0.5 hover:-rotate-1 hover:border-[#fde047] hover:bg-[#241a4e] focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-amber-200 ${className ?? ""}`}
      >
        <UserRound className="h-4 w-4 text-[#7dd3fc]" strokeWidth={2.8} />
        Sign In
        <LogIn className="h-4 w-4 text-[#fde047]" strokeWidth={2.8} />
      </Link>
    );
  }

  return (
    <span className={`${pillClass} ${className ?? ""}`}>
      <UserRound className="h-4 w-4 shrink-0 text-[#7dd3fc]" strokeWidth={2.8} />
      <span className="max-w-32 truncate" title={user.username}>
        {user.username}
      </span>
      {user.isAdmin ? (
        <Link
          href="/admin"
          aria-label="Open admin panel"
          className="ml-0.5 inline-flex min-h-8 items-center gap-1 rounded-[0.6rem_0.8rem_0.55rem_0.85rem/0.75rem_0.55rem_0.85rem_0.65rem] border-2 border-[#2b1947] bg-[#7dd3fc] px-2 py-0.5 font-display text-xs font-extrabold text-[#0c2a44] transition-transform hover:-rotate-2 hover:bg-[#bae6fd] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200"
        >
          <ShieldCheck className="h-3.5 w-3.5" strokeWidth={3} />
          Admin
        </Link>
      ) : null}
      <button
        type="button"
        onClick={() => {
          if (signingOut) return;
          setSigningOut(true);
          void signOut()
            .then(() => {
              if (pathname && pathname !== "/") {
                router.push("/");
              }
            })
            .finally(() => setSigningOut(false));
        }}
        disabled={signingOut}
        aria-label={`Sign out ${user.username}`}
        className="ml-0.5 inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-[0.6rem_0.8rem_0.55rem_0.85rem/0.75rem_0.55rem_0.85rem_0.65rem] border-2 border-[#2b1947] bg-[#fde047] px-2 py-0.5 font-display text-xs font-extrabold text-[#2a1637] transition-transform hover:-rotate-2 hover:bg-[#fef08a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <LogOut className="h-3.5 w-3.5" strokeWidth={3} />
        {signingOut ? "…" : "Sign Out"}
      </button>
    </span>
  );
}
