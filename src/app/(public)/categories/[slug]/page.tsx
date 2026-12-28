import Link from "next/link";
import {
  Coffee,
  Croissant,
  HeartPulse,
  LayoutGrid,
  ShoppingBag,
  Store,
  Utensils,
} from "lucide-react";
import { searchBusinesses } from "@/modules/directory/service";
import { BusinessCard } from "@/components/consumer/BusinessCard";
import { NearMeCafesSection } from "@/components/consumer/NearMeCafesSection";
import {
  ALL_CATEGORIES,
  CATEGORY_TILES,
  LAUNCH_AREAS,
  titleFromSlug,
} from "@/lib/frontend-catalog";

export const revalidate = 300;

const CATEGORY_ICONS = [
  Utensils,
  Coffee,
  Coffee,
  Utensils,
  Store,
  ShoppingBag,
  Croissant,
  HeartPulse,
] as const;

export default async function CategoryPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const meta = ALL_CATEGORIES.find((c) => c.slug === slug);
  const label = meta?.labelEn ?? titleFromSlug(slug);
  const tileIdx = CATEGORY_TILES.findIndex((t) => t.slug === slug);
  const HeroIcon = tileIdx >= 0 ? CATEGORY_ICONS[tileIdx] ?? LayoutGrid : LayoutGrid;

  let items: Awaited<ReturnType<typeof searchBusinesses>>["items"] = [];
  let dbOffline = false;

  try {
    const res = await searchBusinesses({ categorySlug: slug, limit: 24 });
    items = res.items;
  } catch {
    dbOffline = true;
  }

  return (
    <div className="bg-cream py-10">
      <div className="khuji-page-gutter space-y-10">
        {/* Editorial Category Header */}
        <div className="grid gap-6 rounded-[24px] bg-[#F0F1E7] p-8 lg:grid-cols-[1fr_320px] lg:p-10">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-7 items-center rounded-full bg-lime px-3.5 text-[10px] font-bold uppercase tracking-wide text-pine">
                {meta?.verticalKey ?? "dhaka"} vertical
              </span>
              <span className="text-xs font-medium text-moss">
                {items.length} indexed listings
              </span>
            </div>
            <div className="mt-4 flex items-center gap-3">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-pine text-lime">
                <HeroIcon className="size-6" aria-hidden />
              </span>
              <h1 className="font-display text-4xl font-semibold text-pine sm:text-5xl">
                {label}
              </h1>
            </div>
            {meta && meta.subRatings.length > 0 && (
              <div className="mt-5">
                <p className="mb-2 text-[10px] font-bold uppercase tracking-wide text-moss">
                  Verified Sub-Rating Dimensions
                </p>
                <div className="flex flex-wrap gap-2">
                  {meta.subRatings.map((sr) => (
                    <span
                      key={sr.key}
                      className="rounded-full border border-mist bg-white px-3.5 py-1.5 text-xs font-medium text-pine"
                    >
                      {sr.labelEn} · {sr.labelBn}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="rounded-[18px] border border-mist bg-white p-5">
            <p className="text-[10px] font-bold uppercase tracking-wide text-moss">
              Explore {label} by Dhaka Area
            </p>
            <div className="mt-3 grid grid-cols-1 gap-2">
              {LAUNCH_AREAS.map((area) => (
                <Link
                  key={area.slug}
                  href={`/dhaka/${area.slug}/${slug}`}
                  className="flex items-center justify-between rounded-xl bg-cream px-3.5 py-2 text-xs font-semibold text-pine transition hover:bg-lime"
                >
                  <span>
                    {area.nameEn} · {area.nameBn}
                  </span>
                  <span>↗</span>
                </Link>
              ))}
            </div>
          </div>
        </div>

        {/* Rich Visual Category Switcher Grid */}
        <div>
          <h2 className="mb-4 text-sm font-bold uppercase tracking-wide text-moss">
            Switch Category
          </h2>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
            {CATEGORY_TILES.map((cat, idx) => {
              const Icon = CATEGORY_ICONS[idx] ?? LayoutGrid;
              const active = cat.slug === slug;
              return (
                <li key={cat.slug}>
                  <Link
                    href={cat.href}
                    aria-current={active ? "page" : undefined}
                    className={`flex h-[88px] flex-col items-center justify-center rounded-[14px] border px-2 text-center text-xs font-semibold transition ${
                      active
                        ? "border-pine bg-pine text-lime shadow-sm"
                        : "border-mist bg-white text-pine hover:bg-sage"
                    }`}
                  >
                    <Icon aria-hidden className="mb-2 size-4" />
                    <span>{cat.labelEn}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Real-Time GPS Lookup */}
        <NearMeCafesSection category={slug} />

        {/* Indexed Directory Grid */}
        <div>
          <h2 className="mb-5 text-2xl font-semibold text-pine">
            Featured {label} in Dhaka
          </h2>
          {dbOffline ? (
            <div className="rounded-[18px] border border-mist bg-white p-6 text-sm text-moss">
              Live listings are temporarily unavailable while the database is offline.
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-[18px] border border-mist bg-white p-6 text-sm text-moss">
              No indexed listings found in <strong>{label}</strong> yet. Try{" "}
              <strong>Use My Location ⌖</strong> above to pull real-time places from OpenStreetMap.
            </div>
          ) : (
            <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
              {items.map((business) => (
                <li key={business.id}>
                  <BusinessCard
                    business={{
                      id: business.id,
                      slug: business.slug,
                      nameEn: business.nameEn,
                      nameBn: business.nameBn,
                      areaSlug: business.areaSlug,
                      categorySlug: business.categorySlug,
                      ratingCount: business.ratingCount,
                      verifiedRatingCount: business.verifiedRatingCount,
                      bayesianScore: business.bayesianScore,
                    }}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
