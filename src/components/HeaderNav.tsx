"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { HEADER_NAV } from "@/lib/frontend-catalog";

function isNavItemActive(pathname: string, href: string): boolean {
  if (pathname === href) return true;
  if (href.startsWith("/categories/") && pathname.startsWith("/categories/")) return true;
  if (href.startsWith("/dhaka/") && pathname.startsWith("/dhaka/")) return true;
  if (href !== "/" && pathname.startsWith(`${href}/`)) return true;
  return false;
}

export function HeaderNav() {
  const pathname = usePathname() || "/";

  return (
    <nav aria-label="Primary" className="hidden items-center gap-1.5 text-sm text-pine md:flex">
      {HEADER_NAV.map((item) => {
        const active = isNavItemActive(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-full px-3.5 py-1.5 transition ${
              active
                ? "bg-lime font-semibold text-pine"
                : "font-normal text-moss hover:bg-sage hover:text-pine"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
