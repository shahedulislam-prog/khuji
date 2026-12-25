import type { Metadata } from "next";
import Link from "next/link";
import { UserMenuIsland } from "@/components/UserMenuIsland";
import { LanguageProvider } from "@/components/LanguageProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "KHUJI — Verified Reviews & Local Trust Engine for Dhaka",
  description:
    "Discover trusted cafes, restaurants, retail shops, and clinics across Dhaka with verified receipt & TrxID reviews in Bangla and Banglish.",
};

/**
 * STRICT PORTABILITY INVARIANT:
 * Never call cookies() or headers() here. Root layout must remain statically cacheable.
 */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col antialiased">
        <LanguageProvider>
          <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
            <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
              <Link href="/" className="flex items-center gap-2">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 font-bold text-white">
                  খুঁ
                </span>
                <div>
                  <span className="text-lg font-extrabold tracking-tight text-slate-900">KHUJI</span>
                  <span className="ml-1.5 rounded bg-brand-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-brand-700">
                    Dhaka Beta
                  </span>
                </div>
              </Link>
              <UserMenuIsland />
            </div>
          </header>
          <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">{children}</main>
          <footer className="border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
            <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-center gap-x-4 gap-y-2 px-4">
              <span>KHUJI Verified Trust Engine · Map data © OpenStreetMap contributors (ODbL) · OpenFreeMap</span>
              <nav aria-label="Legal" className="flex gap-3">
                <Link href="/legal/privacy" className="underline underline-offset-2">Privacy</Link>
                <Link href="/legal/terms" className="underline underline-offset-2">Terms</Link>
                <Link href="/claim" className="underline underline-offset-2">Claim a business</Link>
              </nav>
            </div>
          </footer>
        </LanguageProvider>
      </body>
    </html>
  );
}
