import Link from "next/link";
import { searchBusinesses } from "@/modules/directory/service";
import { BusinessCard } from "@/components/consumer/BusinessCard";
import {
  CATEGORY_TILES,
  FAQ_ITEMS,
  LAUNCH_AREAS,
  SEARCH_CHIPS,
  TRUST_PANELS,
} from "@/lib/frontend-catalog";

export const revalidate = 600;

export default async function HomePage() {
  let items: Awaited<ReturnType<typeof searchBusinesses>>["items"] = [];
  let dbOffline = false;

  try {
    const res = await searchBusinesses({ limit: 8 });
    items = res.items;
  } catch {
    dbOffline = true;
  }

  return (
    <div className="bg-cream">
      <section className="bg-[#F0F1E7]">
        <div className="khuji-page-gutter grid items-start gap-10 py-8 lg:grid-cols-[minmax(0,1fr)_488px] lg:py-8">
          <div className="min-w-0 pt-2">
            <p className="inline-flex h-7 items-center rounded-full bg-lime px-3.5 text-[10px] font-bold tracking-wide text-pine">
              LOCAL FINDS. EVERYDAY TRUST.
            </p>
            <h1 className="mt-6 max-w-[720px] font-display text-[48px] font-semibold leading-[1.1] tracking-[-0.04em] text-pine sm:text-[66px] sm:leading-[73px]">
              Discover your
              <br />
              next favourite.
            </h1>
            <p className="mt-6 max-w-[580px] text-lg text-moss">
              Great local shops you can trust in Dhaka — receipt-verified reviews in Bangla and
              Banglish, never paid suppression.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                href="/discover"
                className="inline-flex h-12 items-center rounded-full bg-pine px-8 text-sm font-medium text-white"
              >
                Explore businesses ↗
              </Link>
            </div>
            <p className="mt-5 text-xs font-medium text-moss">Verified reviews. All in one place.</p>
          </div>

          <div className="relative mx-auto w-full max-w-[488px] lg:mx-0 lg:justify-self-end">
            <div className="h-[454px] rounded-arch rounded-tr-2xl rounded-bl-2xl rounded-br-arch bg-pine p-8 text-cream">
              <p className="font-display text-3xl font-semibold leading-snug">খুঁজি</p>
              <p className="mt-4 max-w-xs text-sm text-[#D6E1D9]">
                Dhaka&apos;s verified local trust engine. OSM-backed listings, hashed TrxIDs, and a
                Neutrality Charter that keeps honest negative reviews visible.
              </p>
            </div>
            <div className="absolute -left-6 bottom-16 w-[210px] rounded-2xl bg-lime p-5 text-pine shadow-sm sm:left-[-48px]">
              <p className="text-xl font-semibold leading-snug">
                A little local discovery.
                <br />
                A lot more trust.
              </p>
              <Link href="/discover" className="mt-5 inline-block text-[11px] font-medium">
                Discover local ↗
              </Link>
            </div>
          </div>
        </div>

        <div className="khuji-page-gutter pb-16">
          <form
            action="/search"
            method="GET"
            className="flex flex-col gap-4 rounded-editorial border border-mist bg-white p-6 shadow-sm lg:h-[106px] lg:flex-row lg:items-center lg:gap-0 lg:p-0"
          >
            <label className="flex min-w-0 flex-1 items-center gap-3 lg:px-6">
              <span className="sr-only">Search query</span>
              <span aria-hidden className="text-moss">
                ⌕
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-pine">What are you looking for?</span>
                <input
                  type="search"
                  name="q"
                  placeholder="Search cafes, kacchi, বনানী কফি…"
                  className="w-full bg-transparent text-sm text-moss outline-none placeholder:text-moss"
                />
              </span>
            </label>
            <div className="hidden h-[58px] w-px bg-mist lg:block" />
            <label className="flex items-center gap-3 lg:w-[280px] lg:px-6">
              <span className="sr-only">Dhaka area</span>
              <span aria-hidden>⌖</span>
              <select
                name="area"
                defaultValue="dhanmondi"
                className="w-full bg-transparent text-sm font-medium text-pine outline-none"
              >
                {LAUNCH_AREAS.map((area) => (
                  <option key={area.slug} value={area.slug}>
                    {area.nameEn}, Bangladesh
                  </option>
                ))}
              </select>
            </label>
            <div className="lg:pr-7">
              <button
                type="submit"
                className="inline-flex h-12 w-full items-center justify-center rounded-full bg-pine px-10 text-sm font-medium text-white lg:w-[174px]"
              >
                Search ↗
              </button>
            </div>
          </form>
          <p className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs">
            <span className="font-bold uppercase tracking-wide text-moss">Trending searches</span>
            {SEARCH_CHIPS.map((chip, index) => (
              <span key={chip.label} className="flex items-center gap-3">
                {index > 0 ? <span className="text-moss">·</span> : null}
                <Link
                  href={`/search?q=${encodeURIComponent(chip.q)}&area=${encodeURIComponent(chip.area)}`}
                  className="font-medium text-pine hover:underline"
                >
                  {chip.label}
                </Link>
              </span>
            ))}
          </p>
        </div>
      </section>

      <section className="py-10">
        <div className="khuji-page-gutter">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
            <h2 className="text-[26px] font-semibold text-pine">A little something for everyone.</h2>
            <Link href="/categories/cafes" className="text-[13px] font-medium text-pine">
              View all categories ↗
            </Link>
          </div>
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-8">
            {CATEGORY_TILES.map((tile, index) => (
              <li key={tile.slug}>
                <Link
                  href={tile.href}
                  className={`flex h-[104px] flex-col items-center justify-center rounded-[14px] text-[13px] font-medium text-pine ${
                    index === 2 ? "bg-[#E8EFCF]" : "bg-[#F1F2EC]"
                  }`}
                >
                  <span aria-hidden className="mb-3 text-lg">
                    {index + 1}
                  </span>
                  {tile.labelEn}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="bg-[#F0F2EA] py-10">
        <div className="khuji-page-gutter">
          <p className="text-[10px] font-bold uppercase tracking-wide text-moss">
            Your neighbourhood, rediscovered
          </p>
          <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-[32px] font-semibold text-pine">Good businesses. Close to you.</h2>
              <p className="mt-2 text-sm text-moss">Live Dhaka listings from the KHUJI index — no invented ratings.</p>
            </div>
            <Link href="/discover" className="text-[13px] font-medium text-pine">
              All businesses ↗
            </Link>
          </div>
          {dbOffline ? (
            <p className="mt-10 rounded-[14px] border border-mist bg-white p-6 text-sm text-moss">
              The live directory is temporarily unavailable. Listings will return when the database
              connection is restored.
            </p>
          ) : items.length === 0 ? (
            <p className="mt-10 rounded-[14px] border border-mist bg-white p-6 text-sm text-moss">
              No verified Dhaka listings in the live index yet. When OSM dining seed data is present,
              neighbourhood businesses will appear here.
            </p>
          ) : (
            <ul className="mt-10 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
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
      </section>

      <section className="py-10">
        <div className="khuji-page-gutter">
          <div className="grid overflow-hidden rounded-[24px] bg-pine lg:grid-cols-[1fr_572px]">
            <div className="p-10 text-cream lg:p-10">
              <p className="text-[10px] font-bold tracking-wide text-lime">GOOD PLACES. REAL PROOF.</p>
              <h2 className="mt-4 font-display text-4xl font-semibold leading-tight tracking-[-0.03em] sm:text-[44px]">
                One wallet.
                <br />
                So many little wins.
              </h2>
              <p className="mt-6 max-w-md text-[15px] text-[#D6E1D9]">
                Trust signals for Dhaka shops — hashed TrxIDs, QR bills, and a charter that keeps
                verified criticism public. No invented point balances.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link
                  href="/wallet"
                  className="inline-flex h-12 items-center rounded-full bg-lime px-8 text-sm font-medium text-pine"
                >
                  Open trust wallet ↗
                </Link>
                <Link
                  href="/discover"
                  className="inline-flex h-12 items-center rounded-full border border-cream/30 px-8 text-sm font-medium text-cream"
                >
                  Discover
                </Link>
              </div>
              <ol className="mt-10 space-y-3 text-[13px] font-medium">
                <li>01&nbsp;&nbsp;Find a verified Dhaka listing</li>
                <li>02&nbsp;&nbsp;Leave a receipt- or TrxID-backed review</li>
                <li>03&nbsp;&nbsp;Keep honest scores in public view</li>
              </ol>
            </div>
            <div className="bg-[#F0F2E7] p-6 lg:m-9 lg:rounded-[20px]">
              <p className="text-[22px] font-semibold text-pine">Trust wallet</p>
              <p className="mt-1 text-[11px] text-moss">Proof types in Stage 1 — no fake points</p>
              <ul className="mt-6 space-y-3">
                {TRUST_PANELS.map((panel, index) => (
                  <li key={panel.kicker}>
                    <Link
                      href={panel.href}
                      className={`block rounded-xl p-4 text-pine ${
                        index === 0 ? "bg-lime" : index === 1 ? "bg-[#EADFD1]" : "bg-[#DEE8DD]"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-[11px] font-bold">{panel.kicker}</p>
                          <p className="mt-2 text-sm font-semibold">{panel.title}</p>
                          <p className="mt-1 text-[9px] font-medium uppercase tracking-wide">{panel.detail}</p>
                        </div>
                        <span className="text-[9px] font-medium">View ↗</span>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section className="pb-6">
        <div className="khuji-page-gutter grid gap-4 md:grid-cols-2">
          <Link
            href="/for-businesses"
            className="rounded-[24px] bg-sage p-8 text-pine transition hover:bg-[#E8EFCF]"
          >
            <p className="text-[10px] font-bold uppercase tracking-wide text-moss">Merchants</p>
            <h2 className="mt-2 font-display text-3xl font-semibold">For businesses</h2>
            <p className="mt-3 max-w-md text-sm text-moss">
              Claim your OSM listing, issue QR bills, and read verified customer feedback. No NID
              uploads.
            </p>
            <span className="mt-6 inline-block text-sm font-medium">Open merchant path ↗</span>
          </Link>
          <Link
            href="/for-enterprises"
            className="rounded-[24px] bg-pine p-8 text-cream transition hover:opacity-95"
          >
            <p className="text-[10px] font-bold uppercase tracking-wide text-lime">B2B intelligence</p>
            <h2 className="mt-2 font-display text-3xl font-semibold">For enterprises</h2>
            <p className="mt-3 max-w-md text-sm text-[#D6E1D9]">
              Tenant-scoped analytics for groups that already operate on KHUJI — never a public
              scrape of rival shops.
            </p>
            <span className="mt-6 inline-block text-sm font-medium text-lime">Enterprise path ↗</span>
          </Link>
        </div>
      </section>

      <section className="pb-16">
        <div className="khuji-page-gutter max-w-3xl">
          <h2 className="text-[26px] font-semibold text-pine">Questions we can actually answer.</h2>
          <div className="mt-6 divide-y divide-mist border-y border-mist">
            {FAQ_ITEMS.map((item) => (
              <details key={item.q} className="group py-4">
                <summary className="cursor-pointer list-none text-sm font-semibold text-pine marker:content-none">
                  <span className="flex items-center justify-between gap-4">
                    {item.q}
                    <span className="text-moss group-open:hidden">+</span>
                    <span className="hidden text-moss group-open:inline">–</span>
                  </span>
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-moss">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
