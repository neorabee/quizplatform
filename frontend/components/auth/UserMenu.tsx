"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogIn, LogOut, UserRound } from "lucide-react";
import { useAuth } from "./AuthProvider";

export function UserMenu({ className }: { className?: string }) {
  const { user, checking, signOut } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  const pillClass =
    "inline-flex min-h-11 items-center gap-2 rounded-[10px] border border-[#f3e9d6]/20 bg-[#17120e]/90 px-3.5 py-1.5 font-display text-sm font-extrabold text-[#f3e9d6] shadow-[0_4px_0_rgba(0,0,0,0.35)] transition-colors";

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
        className={`${pillClass} hover:border-[#c7a054] hover:bg-[#1f1812] focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#df4433] ${className ?? ""}`}
      >
        <UserRound className="h-4 w-4 text-[#c7a054]" strokeWidth={2.8} />
        Sign In
        <LogIn className="h-4 w-4 text-[#df4433]" strokeWidth={2.8} />
      </Link>
    );
  }

  return (
    <span className={`${pillClass} ${className ?? ""}`}>
      <UserRound className="h-4 w-4 shrink-0 text-[#c7a054]" strokeWidth={2.8} />
      <span className="max-w-32 truncate" title={user.username}>
        {user.username}
      </span>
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
        className="ml-0.5 inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-[7px] border border-[#f3e9d6]/20 bg-transparent px-2 py-0.5 font-display text-xs font-extrabold text-[#f3e9d6]/80 transition-colors hover:border-[#c92f22] hover:bg-[#c92f22]/15 hover:text-[#fff6e8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#df4433] disabled:cursor-not-allowed disabled:opacity-50"
      >
        <LogOut className="h-3.5 w-3.5" strokeWidth={3} />
        {signingOut ? "…" : "Sign Out"}
      </button>
    </span>
  );
}
