import Link from "next/link";
import { searchBusinesses } from "@/modules/directory/service";
import { BusinessCard } from "@/components/consumer/BusinessCard";
import { NearMeCafesSection } from "@/components/consumer/NearMeCafesSection";
import { CATEGORY_TILES, LAUNCH_AREAS } from "@/lib/frontend-catalog";

export const revalidate = 300;

export default async function DiscoverPage() {
  let items: Awaited<ReturnType<typeof searchBusinesses>>["items"] = [];
  let dbOffline = false;

  try {
    const res = await searchBusinesses({ limit: 24 });
    items = res.items;
  } catch {
    dbOffline = true;
  }

  return (
    <div className="bg-cream py-10">
      <div className="khuji-page-gutter space-y-10">
        <div className="rounded-[24px] bg-[#F0F1E7] p-8 lg:p-10">
          <p className="inline-flex h-7 items-center rounded-full bg-lime px-3.5 text-[10px] font-bold tracking-wide text-pine">
            DHAKA DIRECTORY
          </p>
          <h1 className="mt-4 font-display text-4xl font-semibold tracking-tight text-pine sm:text-5xl">
            Discover verified local businesses.
          </h1>
          <p className="mt-3 max-w-2xl text-base text-moss">
            Browse OpenStreetMap-backed listings across Gulshan, Banani, Dhanmondi, and Uttara.
            Every score reflects real receipt, QR bill, or bKash/Nagad TrxID-backed reviews.
          </p>

          <form
            action="/search"
            method="GET"
            className="mt-6 flex flex-col gap-3 rounded-editorial border border-mist bg-white p-4 sm:flex-row sm:items-center"
          >
            <input
              type="search"
              name="q"
              placeholder="Search cafes, kacchi, clinics, বনানী…"
              className="min-w-0 flex-1 bg-transparent px-2 text-sm text-pine outline-none placeholder:text-moss"
            />
            <select
              name="area"
              defaultValue=""
              className="rounded-xl border border-mist bg-cream px-3 py-2 text-sm font-medium text-pine outline-none"
            >
              <option value="">All Dhaka areas</option>
              {LAUNCH_AREAS.map((area) => (
                <option key={area.slug} value={area.slug}>
                  {area.nameEn}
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

        <NearMeCafesSection category="cafes" />

        <div>
          <h2 className="text-sm font-bold uppercase tracking-wide text-moss">Browse by category</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {CATEGORY_TILES.map((cat) => (
              <Link
                key={cat.slug}
                href={cat.href}
                className="rounded-full border border-mist bg-white px-4 py-2 text-xs font-semibold text-pine transition hover:bg-sage"
              >
                {cat.labelEn}
              </Link>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-6 flex items-end justify-between gap-3">
            <h2 className="text-2xl font-semibold text-pine">All indexed Dhaka listings</h2>
            <span className="text-xs font-medium text-moss">{items.length} shown</span>
          </div>

          {dbOffline ? (
            <div className="rounded-[18px] border border-mist bg-white p-6 text-sm text-moss">
              The live directory is temporarily unavailable. Connect <code>DATABASE_URL</code> and
              run migrations + OSM seeding to view live Dhaka listings.
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-[18px] border border-mist bg-white p-6 text-sm text-moss">
              No verified Dhaka listings in the live index yet.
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
