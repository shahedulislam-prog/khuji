import Link from "next/link";
import { searchBusinesses } from "@/modules/directory/service";
import { BusinessCard } from "@/components/consumer/BusinessCard";
import {
  ALL_CATEGORIES,
  CATEGORY_TILES,
  LAUNCH_AREAS,
  titleFromSlug,
} from "@/lib/frontend-catalog";

export const revalidate = 300;

export default async function CategoryPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const meta = ALL_CATEGORIES.find((c) => c.slug === slug);
  const label = meta?.labelEn ?? titleFromSlug(slug);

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
      <div className="khuji-page-gutter space-y-8">
        <div className="rounded-[24px] bg-[#F0F1E7] p-8 lg:p-10">
          <p className="inline-flex h-7 items-center rounded-full bg-lime px-3.5 text-[10px] font-bold uppercase tracking-wide text-pine">
            {meta?.verticalKey ?? "dhaka"} vertical
          </p>
          <h1 className="mt-4 font-display text-4xl font-semibold text-pine sm:text-5xl">
            {label} in Dhaka
          </h1>
          {meta && meta.subRatings.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {meta.subRatings.map((sr) => (
                <span
                  key={sr.key}
                  className="rounded-full border border-mist bg-white px-3 py-1 text-xs font-medium text-pine"
                >
                  {sr.labelEn} · {sr.labelBn}
                </span>
              ))}
            </div>
          )}
          <div className="mt-6 flex flex-wrap gap-2">
            {LAUNCH_AREAS.map((area) => (
              <Link
                key={area.slug}
                href={`/dhaka/${area.slug}/${slug}`}
                className="rounded-full bg-pine px-4 py-2 text-xs font-medium text-white hover:bg-brand-700"
              >
                {area.nameEn} ↗
              </Link>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {CATEGORY_TILES.map((cat) => (
            <Link
              key={cat.slug}
              href={cat.href}
              className={`rounded-full px-4 py-2 text-xs font-semibold transition ${
                cat.slug === slug
                  ? "bg-lime text-pine"
                  : "border border-mist bg-white text-pine hover:bg-sage"
              }`}
            >
              {cat.labelEn}
            </Link>
          ))}
        </div>

        {dbOffline ? (
          <div className="rounded-[18px] border border-mist bg-white p-6 text-sm text-moss">
            Live listings are temporarily unavailable while the database is offline.
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-[18px] border border-mist bg-white p-6 text-sm text-moss">
            No indexed listings found in <strong>{label}</strong> yet.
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
  );
}
