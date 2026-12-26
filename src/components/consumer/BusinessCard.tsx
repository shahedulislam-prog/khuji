"use client";

import Link from "next/link";
import { LocalizedBusinessName } from "@/components/LocalizedBusinessName";
import { useSavedBusinesses } from "@/hooks/useSavedBusinesses";

export type BusinessCardModel = {
  id: string;
  slug: string;
  nameEn: string;
  nameBn?: string | null;
  areaSlug: string;
  categorySlug: string;
  ratingCount: number;
  verifiedRatingCount: number;
  bayesianScore: number;
};

export function BusinessCard({ business }: { business: BusinessCardModel }) {
  const { isSaved, toggleSaved } = useSavedBusinesses();
  const saved = isSaved(business.id);
  const hasRatings = business.ratingCount > 0;
  const verified = business.verifiedRatingCount > 0;

  return (
    <article className="relative flex flex-col overflow-hidden rounded-[14px] bg-white">
      <div className="relative h-[180px] bg-sage">
        <span className="absolute left-3 top-3.5 rounded-[14px] bg-white px-3 py-1.5 text-[11px] font-semibold text-pine">
          {business.areaSlug}
        </span>
        <button
          type="button"
          onClick={() => toggleSaved(business.id)}
          aria-pressed={saved}
          aria-label={saved ? "Remove from saved businesses" : "Save business"}
          className="absolute right-3 top-3.5 flex size-[34px] items-center justify-center rounded-full bg-white text-lg text-pine"
        >
          {saved ? "♥" : "♡"}
        </button>
      </div>
      <div className="flex flex-1 flex-col px-4 pb-4 pt-4">
        <div className="flex items-start justify-between gap-2">
          <Link href={`/p/${business.slug}`} className="text-[19px] font-semibold leading-snug text-pine hover:underline">
            <LocalizedBusinessName nameEn={business.nameEn} nameBn={business.nameBn} />
            {verified ? "  ✓" : null}
          </Link>
          <span className="shrink-0 text-xs font-semibold text-pine">
            {hasRatings ? `★ ${business.bayesianScore.toFixed(1)}` : "New listing"}
          </span>
        </div>
        <p className="mt-2 text-xs text-moss">
          {business.categorySlug} · {business.areaSlug}
        </p>
        <div className="mt-3 h-px w-full bg-mist" />
        <div className="mt-3 flex items-center justify-between text-xs font-medium text-pine">
          <span>{verified ? "Verified reviews on KHUJI" : "Unverified listing"}</span>
          <Link href={`/p/${business.slug}`} aria-label={`Open ${business.nameEn}`}>
            ↗
          </Link>
        </div>
      </div>
    </article>
  );
}
