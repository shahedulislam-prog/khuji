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
    <div className="flex items-center gap-2 text-sm sm:gap-3">
      <button
        type="button"
        onClick={() => setLanguage(language === "en" ? "bn" : "en")}
        className="whitespace-nowrap rounded-full border border-mist px-3 py-2 text-xs font-semibold text-pine hover:bg-sage"
        aria-label={language === "en" ? "Switch language to Bengali" : "Switch language to English"}
      >
        {language === "en" ? "EN | বাংলা" : "বাংলা | EN"}
      </button>
      {!user ? (
        <>
          <Link
            href="/dashboard"
            className="hidden font-medium text-pine hover:underline sm:inline"
          >
            For Merchants
          </Link>
          <a
            href="/signin"
            className="inline-flex h-12 items-center justify-center rounded-full bg-pine px-6 text-sm font-medium text-white hover:bg-brand-700"
          >
            Log in / Sign up
          </a>
        </>
      ) : (
        <>
          {(user.role === "merchant" || user.role === "admin") && (
            <Link href="/dashboard" className="hidden font-medium text-pine hover:underline sm:inline">
              B2B Portal
            </Link>
          )}
          {user.role === "admin" && (
            <Link href="/admin" className="hidden font-medium text-pine hover:underline sm:inline">
              Admin
            </Link>
          )}
          <Link
            href="/account"
            className="max-w-24 truncate rounded-full bg-sage px-3 py-2 font-medium text-pine hover:bg-lime sm:max-w-none"
          >
            {user.displayName ?? user.name ?? "Member"}
          </Link>
        </>
      )}
    </div>
  );
}
