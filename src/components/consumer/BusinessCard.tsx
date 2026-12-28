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

const CAFE_IMAGES = ["/images/card-cafe-1.jpg", "/images/card-cafe-2.jpg"] as const;

function pickCardImage(slug: string, categorySlug: string): string {
  let hash = 0;
  for (let i = 0; i < slug.length; i++) {
    hash = (hash * 31 + slug.charCodeAt(i)) >>> 0;
  }
  const cat = categorySlug.toLowerCase();
  if (cat === "dining" || cat === "restaurants" || cat === "restaurant" || cat === "fast_food") {
    return "/images/card-dining-1.jpg";
  }
  if (cat === "retail" || cat === "shops" || cat === "clinics") {
    return hash % 2 === 0 ? "/images/hero-dhaka.jpg" : "/images/card-cafe-2.jpg";
  }
  return CAFE_IMAGES[hash % CAFE_IMAGES.length]!;
}

export function BusinessCard({ business }: { business: BusinessCardModel }) {
  const { isSaved, toggleSaved } = useSavedBusinesses();
  const saved = isSaved(business.id);
  const hasRatings = business.ratingCount > 0;
  const verified = business.verifiedRatingCount > 0;
  const imageSrc = pickCardImage(business.slug, business.categorySlug);

  return (
    <article className="relative flex flex-col overflow-hidden rounded-[14px] border border-mist/60 bg-white">
      <div className="relative h-[180px] overflow-hidden bg-sage">
        <img
          src={imageSrc}
          alt={`${business.nameEn} in ${business.areaSlug}`}
          width={400}
          height={180}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.03]"
        />
        <span className="absolute left-3 top-3.5 rounded-[14px] bg-white/95 px-3 py-1.5 text-[11px] font-semibold text-pine shadow-sm backdrop-blur-sm">
          {business.areaSlug}
        </span>
        <button
          type="button"
          onClick={() => toggleSaved(business.id)}
          aria-pressed={saved}
          aria-label={saved ? "Remove from saved businesses" : "Save business"}
          className="absolute right-3 top-3.5 flex size-[34px] items-center justify-center rounded-full bg-white/95 text-lg text-pine shadow-sm backdrop-blur-sm"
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
