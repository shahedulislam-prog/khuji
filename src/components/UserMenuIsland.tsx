"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/components/LanguageProvider";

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
  const { language, setLanguage } = useLanguage();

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

  return (
    <div className="flex items-center gap-2 text-xs sm:gap-3 sm:text-sm">
      <button
        type="button"
        onClick={() => setLanguage(language === "en" ? "bn" : "en")}
        className="whitespace-nowrap rounded-md border border-slate-200 px-2 py-1.5 font-semibold text-slate-700 hover:bg-slate-100"
        aria-label={language === "en" ? "Switch language to Bengali" : "Switch language to English"}
      >
        {language === "en" ? "EN | বাংলা" : "বাংলা | EN"}
      </button>
      {!user ? (
        <>
        <Link
          href="/dashboard"
          className="hidden rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100 sm:inline"
        >
          For Merchants
        </Link>
        <a
          href="/signin"
          className="rounded-lg bg-brand-600 px-3 py-1.5 font-semibold text-white hover:bg-brand-700"
        >
          Sign in
        </a>
        </>
      ) : (
        <>
          {(user.role === "merchant" || user.role === "admin") && (
            <Link href="/dashboard" className="hidden font-medium text-brand-700 hover:underline sm:inline">
              B2B Portal
            </Link>
          )}
          {user.role === "admin" && (
            <Link href="/admin" className="hidden font-medium text-amber-700 hover:underline sm:inline">
              Admin
            </Link>
          )}
          <Link
            href="/account"
            className="max-w-24 truncate rounded-full bg-brand-100 px-2 py-1 font-medium text-brand-900 hover:bg-brand-200 sm:max-w-none sm:px-3"
          >
            {user.displayName ?? user.name ?? "Member"}
          </Link>
        </>
      )}
    </div>
  );
}
