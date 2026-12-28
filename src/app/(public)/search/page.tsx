import type { Metadata } from "next";
import Link from "next/link";
import { searchBusinesses } from "@/modules/directory/service";
import { BusinessCard } from "@/components/consumer/BusinessCard";
import { CATEGORY_TILES, LAUNCH_AREAS } from "@/lib/frontend-catalog";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Search Dhaka Businesses | KHUJI",
  robots: { index: false, follow: true },
};

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; area?: string; category?: string }>;
}) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const area = (sp.area ?? "").trim();
  const category = (sp.category ?? "").trim();

  let items: Awaited<ReturnType<typeof searchBusinesses>>["items"] = [];
  let dbOffline = false;

  try {
    const res = await searchBusinesses({
      query: q || undefined,
      areaSlug: area || undefined,
      categorySlug: category || undefined,
      limit: 24,
    });
    items = res.items;
  } catch {
    dbOffline = true;
  }

  return (
    <div className="bg-cream py-10">
      <div className="khuji-page-gutter space-y-8">
        <div className="rounded-[24px] bg-[#F0F1E7] p-6 lg:p-8">
          <p className="text-[10px] font-bold uppercase tracking-wide text-moss">
            Bangla &amp; Banglish PostGIS Search
          </p>
          <h1 className="mt-2 font-display text-3xl font-semibold text-pine sm:text-4xl">
            {q ? `Results for “${q}”` : "Search Dhaka listings"}
          </h1>

          <form
            action="/search"
            method="GET"
            className="mt-6 grid gap-3 rounded-editorial border border-mist bg-white p-4 lg:grid-cols-[1fr_220px_200px_auto]"
          >
            <input
              type="search"
              name="q"
              defaultValue={q}
              placeholder="Search cafes, kacchi, বনানী কফি…"
              className="min-w-0 bg-transparent px-2 text-sm text-pine outline-none placeholder:text-moss"
            />
            <select
              name="area"
              defaultValue={area}
              className="rounded-xl border border-mist bg-cream px-3 py-2 text-sm font-medium text-pine outline-none"
            >
              <option value="">All areas</option>
              {LAUNCH_AREAS.map((a) => (
                <option key={a.slug} value={a.slug}>
                  {a.nameEn}
                </option>
              ))}
            </select>
            <select
              name="category"
              defaultValue={category}
              className="rounded-xl border border-mist bg-cream px-3 py-2 text-sm font-medium text-pine outline-none"
            >
              <option value="">All categories</option>
              {CATEGORY_TILES.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.labelEn}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="inline-flex h-11 items-center justify-center rounded-full bg-pine px-7 text-sm font-medium text-white hover:bg-brand-700"
            >
              Search ↗
            </button>
          </form>
        </div>

        <div className="flex items-center justify-between text-xs text-moss">
          <span>
            {items.length} matching {items.length === 1 ? "listing" : "listings"}
            {area ? ` in ${area}` : ""}
            {category ? ` · ${category}` : ""}
          </span>
          <Link href="/discover" className="font-semibold text-pine hover:underline">
            Clear filters
          </Link>
        </div>

        {dbOffline ? (
          <div className="rounded-[18px] border border-mist bg-white p-6 text-sm text-moss">
            Search is temporarily unavailable while the database is offline.
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-[18px] border border-mist bg-white p-8 text-center">
            <p className="text-base font-semibold text-pine">No matching listings found.</p>
            <p className="mt-2 text-sm text-moss">
              Try a broader Banglish term, clear the area filter, or browse all Dhaka listings.
            </p>
            <Link
              href="/discover"
              className="mt-5 inline-flex h-11 items-center rounded-full bg-pine px-6 text-sm font-medium text-white"
            >
              Browse directory ↗
            </Link>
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
