import Link from "next/link";
import { listPublicOffers } from "@/modules/loyalty/service";

export const revalidate = 120;

export default async function OffersPage() {
  let offers: Awaited<ReturnType<typeof listPublicOffers>> = [];
  let dbOffline = false;

  try {
    offers = await listPublicOffers(24);
  } catch {
    dbOffline = true;
  }

  return (
    <div className="bg-cream py-10">
      <div className="khuji-page-gutter space-y-8">
        <div className="rounded-[24px] bg-[#F0F1E7] p-8 lg:p-10">
          <p className="inline-flex h-7 items-center rounded-full bg-lime px-3.5 text-[10px] font-bold tracking-wide text-pine">
            GOOD FINDS. BETTER PRICES.
          </p>
          <h1 className="mt-4 font-display text-4xl font-semibold text-pine sm:text-5xl">
            Your next great deal is right here.
          </h1>
          <p className="mt-3 max-w-2xl text-base text-moss">
            Live perks, return-visit rewards, and local offers published directly by verified Dhaka
            merchants on KHUJI.
          </p>
        </div>

        {dbOffline ? (
          <div className="rounded-[18px] border border-mist bg-white p-6 text-sm text-moss">
            Live offers are temporarily unavailable while the database is offline.
          </div>
        ) : offers.length === 0 ? (
          <div className="rounded-[18px] border border-mist bg-white p-8 text-center">
            <p className="text-base font-semibold text-pine">No active merchant offers yet.</p>
            <p className="mt-2 text-sm text-moss">
              Merchants can publish deals and loyalty perks directly from their B2B portal.
            </p>
            <Link
              href="/for-businesses"
              className="mt-5 inline-flex h-11 items-center rounded-full bg-pine px-6 text-sm font-medium text-white"
            >
              Merchant portal ↗
            </Link>
          </div>
        ) : (
          <ul className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {offers.map((offer) => (
              <li key={offer.id}>
                <article className="flex h-full flex-col justify-between rounded-[18px] border border-mist bg-white p-5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full bg-lime px-3 py-1 text-[10px] font-bold uppercase text-pine">
                        {offer.badgeLabel}
                      </span>
                      {offer.promoCode && (
                        <code className="rounded bg-sage px-2 py-0.5 text-xs font-semibold text-pine">
                          {offer.promoCode}
                        </code>
                      )}
                    </div>
                    <p className="mt-4 text-xs font-semibold text-moss">
                      {offer.businessName} · {offer.areaSlug}
                    </p>
                    <h2 className="mt-1 font-display text-xl font-semibold text-pine">
                      {offer.title}
                    </h2>
                    <p className="mt-2 text-xs leading-relaxed text-moss">{offer.description}</p>
                  </div>
                  <div className="mt-5 flex items-center justify-between border-t border-mist pt-3 text-xs font-semibold text-pine">
                    <span>
                      {offer.validUntil
                        ? `Ends ${new Date(offer.validUntil).toLocaleDateString()}`
                        : "Ongoing perk"}
                    </span>
                    <Link href={`/p/${offer.businessSlug}`} className="hover:underline">
                      View offer ↗
                    </Link>
                  </div>
                </article>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
