import { notFound, permanentRedirect, redirect } from "next/navigation";
import Link from "next/link";
import { getBusinessBySlug } from "@/modules/directory/service";
import { getBusinessLoyaltyAndOffers } from "@/modules/loyalty/service";
import { ReviewComposerIsland } from "@/components/ReviewComposerIsland";
import { OpenStatusBadge } from "@/components/OpenStatusBadge";
import { LocalizedBusinessName } from "@/components/LocalizedBusinessName";
import { JoinLoyaltyButton } from "@/components/consumer/JoinLoyaltyButton";

export const revalidate = 300;

export default async function BusinessProfilePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const resolved = await getBusinessBySlug(slug);

  if (resolved.kind === "not_found") {
    notFound();
  }
  if (resolved.kind === "redirect") {
    if (resolved.redirectMode === "301") {
      permanentRedirect(`/p/${resolved.targetSlug}`);
    }
    redirect(`/p/${resolved.targetSlug}`);
  }

  const { business, bayesianScore, reviews } = resolved;
  const { offers, programs } = await getBusinessLoyaltyAndOffers(
    business.id,
    business.organizationId
  ).catch(() => ({ offers: [], programs: [] }));
  const ratingAvg =
    business.ratingCount > 0 ? Number((business.ratingSum / business.ratingCount).toFixed(2)) : 0;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: business.nameEn,
    alternateName: business.nameBn ?? undefined,
    address: {
      "@type": "PostalAddress",
      streetAddress: business.addressEn ?? business.areaSlug,
      addressLocality: "Dhaka",
      addressCountry: "BD",
    },
    ...(business.ratingCount > 0
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: ratingAvg,
            reviewCount: business.ratingCount,
          },
        }
      : {}),
  };

  return (
    <div className="khuji-page-gutter space-y-6 py-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase text-brand-700">
              {business.areaSlug} · {business.categorySlug}
            </p>
            <h1 className="mt-1 text-2xl font-extrabold text-slate-900">
              <LocalizedBusinessName nameEn={business.nameEn} nameBn={business.nameBn} />
            </h1>
            <OpenStatusBadge businessId={business.id} />
            <p className="mt-2 text-sm text-slate-600">{business.addressEn ?? "Dhaka, Bangladesh"}</p>
            {business.organizationId === null && (
              <Link
                href={`/claim?businessId=${encodeURIComponent(business.id)}&name=${encodeURIComponent(business.nameEn)}&slug=${encodeURIComponent(business.slug)}`}
                className="mt-3 inline-block text-xs font-medium text-slate-500 underline decoration-slate-300 underline-offset-2 hover:text-brand-700"
              >
                Own this business? Claim free
              </Link>
            )}
          </div>
          <div className="rounded-xl bg-brand-50 px-4 py-3 text-right">
            <div className="text-2xl font-extrabold text-brand-800">{bayesianScore.toFixed(2)} ★</div>
            <div className="text-xs text-brand-700">
              {business.ratingCount} total · {business.verifiedRatingCount} verified
            </div>
          </div>
        </div>
      </section>

      {(programs.length > 0 || offers.length > 0) && (
        <section className="grid gap-4 rounded-2xl border border-mist bg-white p-6 md:grid-cols-2">
          {programs.length > 0 && (
            <div className="space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-wide text-moss">
                Digital Loyalty Cards
              </p>
              {programs.map((prog) => (
                <div key={prog.id} className="rounded-xl border border-mist bg-sage/40 p-4">
                  <p className="text-sm font-bold text-pine">{prog.name}</p>
                  <p className="mt-1 text-xs text-moss">
                    Collect {prog.stampsRequired} stamps → {prog.rewardTitle}
                  </p>
                  <div className="mt-3">
                    <JoinLoyaltyButton programId={prog.id} programName={prog.name} />
                  </div>
                </div>
              ))}
            </div>
          )}
          {offers.length > 0 && (
            <div className="space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-wide text-moss">
                Active Perks &amp; Offers
              </p>
              {offers.map((offer) => (
                <div key={offer.id} className="rounded-xl border border-mist bg-[#F8F8F0] p-4">
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-lime px-2.5 py-0.5 text-[10px] font-bold text-pine">
                      {offer.badgeLabel}
                    </span>
                    {offer.promoCode && (
                      <code className="rounded bg-white px-2 py-0.5 text-[11px] font-semibold">
                        {offer.promoCode}
                      </code>
                    )}
                  </div>
                  <p className="mt-2 text-sm font-bold text-pine">{offer.title}</p>
                  <p className="mt-1 text-xs text-moss">{offer.description}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <ReviewComposerIsland
        businessId={business.id}
        areaSlug={business.areaSlug}
        categorySlug={business.categorySlug}
        businessNameEn={business.nameEn}
        businessNameBn={business.nameBn}
        submissionState={business.reviewSubmissionState}
      />

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-slate-900">Community Reviews</h2>
        {reviews.length === 0 ? (
          <p className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-500">
            No reviews yet. Be the first verified reviewer for {business.nameEn}.
          </p>
        ) : (
          reviews.map((rev) => (
            <article key={rev.id} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-semibold text-slate-800">{rev.authorDisplaySnapshot}</span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium uppercase">
                  {rev.verificationTier === "unverified" ? "Community" : `Verified (${rev.verificationTier})`}
                </span>
              </div>
              <div className="mt-1 text-sm font-bold text-brand-700">{rev.overallRating} / 5 ★</div>
              {rev.bodyText && <p className="mt-1 text-sm text-slate-700">{rev.bodyText}</p>}
            </article>
          ))
        )}
      </section>
    </div>
  );
}
