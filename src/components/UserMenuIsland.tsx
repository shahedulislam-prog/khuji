"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

interface SessionPayload {
  user?: {
    displayName?: string;
    name?: string;
    role?: string;
  };
}

/**
 * Client-side auth island so root layout and all (public) pages remain 100% cookie-free
 * and serve x-vercel-cache: HIT from Cloudflare/Vercel Edge.
 */
export function UserMenuIsland() {
  const [user, setUser] = useState<SessionPayload["user"] | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/get-session", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: SessionPayload | null) => {
        if (active && data?.user) setUser(data.user);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  if (!user) {
    return (
      <div className="flex items-center gap-2 text-sm">
        <Link
          href="/dashboard"
          className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100"
        >
          For Merchants
        </Link>
        <a
          href="/api/auth/signin/google"
          className="rounded-lg bg-brand-600 px-3 py-1.5 font-semibold text-white hover:bg-brand-700"
        >
          Sign in
        </a>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3 text-sm">
      {(user.role === "merchant" || user.role === "admin") && (
        <Link href="/dashboard" className="font-medium text-brand-700 hover:underline">
          B2B Portal
        </Link>
      )}
      {user.role === "admin" && (
        <Link href="/admin" className="font-medium text-amber-700 hover:underline">
          Admin
        </Link>
      )}
      <span className="rounded-full bg-brand-100 px-3 py-1 font-medium text-brand-900">
        {user.displayName ?? user.name ?? "Member"}
      </span>
    </div>
  );
}
