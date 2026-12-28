import type { Metadata } from "next";
import { searchBusinesses } from "@/modules/directory/service";
import { DhakaMapView } from "@/components/DhakaMapView";
import { AreaSearchControls } from "@/components/AreaSearchControls";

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
      nameBn: i.nameBn,
      lat: i.lat,
      lng: i.lng,
      bayesianScore: i.bayesianScore,
    }));

  return (
    <div className="khuji-page-gutter space-y-6 py-8">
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

      <AreaSearchControls
        initialItems={items}
        areaSlug={area}
        categorySlug={category}
        initialQuery={sp.q ?? ""}
      />
    </div>
  );
}
