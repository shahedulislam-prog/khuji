import type { Metadata } from "next";
import Link from "next/link";
import { searchBusinesses } from "@/modules/directory/service";
import { DhakaMapView } from "@/components/DhakaMapView";

export const revalidate = 300; // Cookie-free ISR (5 minutes)

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ area: string; category: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const { area, category } = await params;
  const sp = await searchParams;
  const hasFilterQuery = Object.keys(sp).length > 0;

  return {
    title: `Best Verified ${category} in ${area}, Dhaka | KHUJI`,
    description: `Compare transaction-verified ratings for ${category} in ${area}, Dhaka on KHUJI.`,
    // Protect Vercel Origin Transfer & CPU from AI scraper query-string explosion
    robots: hasFilterQuery ? { index: false, follow: true } : { index: true, follow: true },
  };
}

export default async function AreaCategoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ area: string; category: string }>;
  searchParams: Promise<{ q?: string }>;
}) {
  const { area, category } = await params;
  const sp = await searchParams;

  let items: Awaited<ReturnType<typeof searchBusinesses>>["items"] = [];
  let dbOffline = false;

  try {
    const res = await searchBusinesses({
      areaSlug: area,
      categorySlug: category,
      query: sp.q,
      limit: 25,
    });
    items = res.items;
  } catch {
    dbOffline = true;
  }

  const mapPins = items
    .filter((i): i is typeof i & { lat: number; lng: number } => i.lat !== null && i.lng !== null)
    .map((i) => ({
      slug: i.slug,
      nameEn: i.nameEn,
      lat: i.lat,
      lng: i.lng,
      bayesianScore: i.bayesianScore,
    }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-700">
            Dhaka · {area}
          </p>
          <h1 className="text-2xl font-extrabold capitalize text-slate-900">
            {category} in {area}
          </h1>
        </div>
        <span className="text-xs text-slate-500">{items.length} verified listings</span>
      </div>

      <DhakaMapView pins={mapPins} />

      {dbOffline && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Connect <code>DATABASE_URL</code> and run <code>pnpm db:migrate</code> +{" "}
          <code>scripts/seed-dhaka-osm.py</code> to populate Dhaka listings.
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {items.map((biz) => (
          <div
            key={biz.id}
            className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <Link href={`/p/${biz.slug}`} className="text-base font-bold text-slate-900 hover:text-brand-700">
                  {biz.nameEn}
                  {biz.nameBn && <span className="ml-2 text-sm font-normal text-slate-500">{biz.nameBn}</span>}
                </Link>
                <span className="rounded-lg bg-brand-50 px-2 py-1 text-xs font-bold text-brand-800">
                  {biz.bayesianScore.toFixed(1)} ★
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-600">{biz.addressEn ?? biz.areaSlug}</p>
            </div>

            <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
              <span>
                {biz.ratingCount} reviews ({biz.verifiedRatingCount} verified)
              </span>
              {biz.googleMapsUrl && (
                <a
                  href={biz.googleMapsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-brand-700 hover:underline"
                >
                  Directions ↗
                </a>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
