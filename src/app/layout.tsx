import type { Metadata } from "next";
import Link from "next/link";
import { Fraunces, Inter } from "next/font/google";
import { UserMenuIsland } from "@/components/UserMenuIsland";
import { LanguageProvider } from "@/components/LanguageProvider";
import { FOOTER_COLUMNS, HEADER_NAV } from "@/lib/frontend-catalog";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});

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
    <html lang="en" className={`${inter.variable} ${fraunces.variable}`}>
      <body className="flex min-h-screen flex-col bg-cream font-sans antialiased text-pine">
        <LanguageProvider>
          <header className="sticky top-0 z-30 h-24 border-b border-mist bg-cream/95 backdrop-blur">
            <div className="khuji-page-gutter flex h-full items-center justify-between gap-4">
              <div className="flex items-center gap-8 lg:gap-12">
                <Link href="/" className="font-display text-[32px] font-bold leading-none tracking-tight text-pine">
                  khuji.<span className="ml-1 align-middle text-sm font-sans font-semibold">খুঁজি</span>
                </Link>
                <nav aria-label="Primary" className="hidden items-center gap-6 text-sm text-pine md:flex">
                  {HEADER_NAV.map((item, index) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={index === 0 ? "font-semibold" : "font-normal"}
                    >
                      {item.label}
                    </Link>
                  ))}
                </nav>
              </div>
              <UserMenuIsland />
            </div>
          </header>
          <main className="w-full flex-1">{children}</main>
          <footer className="bg-pine text-cream">
            <div className="khuji-page-gutter grid gap-10 py-12 md:grid-cols-2 lg:grid-cols-5">
              <div>
                <p className="font-display text-4xl font-bold">khuji.</p>
                <p className="mt-4 max-w-xs text-[15px] leading-snug text-[#D6E1D9]">
                  Discover local.
                  <br />
                  Make every day a little more trustworthy.
                </p>
              </div>
              {FOOTER_COLUMNS.map((column) => (
                <div key={column.title}>
                  <p className="text-sm font-semibold">{column.title}</p>
                  <ul className="mt-4 space-y-2 text-xs text-[#D6E1D9]">
                    {column.links.map((link) => (
                      <li key={link.href + link.label}>
                        <Link href={link.href} className="hover:text-lime">
                          {link.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <div className="khuji-page-gutter border-t border-white/10 py-6 text-[11px] text-[#D6E1D9]">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p>
                  © 2026 KHUJI. Neutrality Charter: verified negative reviews are never hidden.
                  Map data © OpenStreetMap contributors (ODbL) · OpenFreeMap.
                </p>
                <nav aria-label="Legal" className="flex gap-3">
                  <Link href="/legal/privacy" className="hover:text-lime">
                    Privacy
                  </Link>
                  <span>·</span>
                  <Link href="/legal/terms" className="hover:text-lime">
                    Terms
                  </Link>
                </nav>
              </div>
            </div>
          </footer>
        </LanguageProvider>
      </body>
    </html>
  );
}
