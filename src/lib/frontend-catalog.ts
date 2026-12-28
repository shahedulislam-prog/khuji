import registry from "@config/verticals.json";

type VerticalRecord = {
  categories: string[];
  subRatings?: Array<{ key: string; labelEn: string; labelBn: string }>;
  allowedProofTypes?: string[];
};

type VerticalsFile = {
  defaultLaunchAreas: string[];
  verticals: Record<string, VerticalRecord>;
};

const data = registry as VerticalsFile;

const AREA_COPY: Record<string, { nameEn: string; nameBn: string; vibe: string }> = {
  gulshan: {
    nameEn: "Gulshan",
    nameBn: "গুলশান",
    vibe: "Specialty cafes, dining & flagship clinics",
  },
  banani: {
    nameEn: "Banani",
    nameBn: "বনানী",
    vibe: "Roasteries, boutiques & late-night kitchens",
  },
  dhanmondi: {
    nameEn: "Dhanmondi",
    nameBn: "ধানমন্ডি",
    vibe: "Lakeside walks, bookstores & comfort food",
  },
  "uttara-east": {
    nameEn: "Uttara East",
    nameBn: "উত্তরা পূর্ব",
    vibe: "Neighbourhood bakeries, retail & family dining",
  },
  "uttara-west": {
    nameEn: "Uttara West",
    nameBn: "উত্তরা পশ্চিম",
    vibe: "Quiet cafes, clinics & everyday essentials",
  },
};

export function titleFromSlug(slug: string): string {
  return slug
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export const LAUNCH_AREAS = data.defaultLaunchAreas
  .filter((slug) => slug !== "uttara")
  .map((slug) => ({
    slug,
    nameEn: AREA_COPY[slug]?.nameEn ?? titleFromSlug(slug),
    nameBn: AREA_COPY[slug]?.nameBn ?? titleFromSlug(slug),
    vibe: AREA_COPY[slug]?.vibe ?? "Verified Dhaka neighbourhood listings",
  }));

const seenCategories = new Set<string>();
export const CATEGORY_TILES = Object.values(data.verticals)
  .flatMap((vertical) => vertical.categories)
  .filter((slug) => {
    if (seenCategories.has(slug)) return false;
    seenCategories.add(slug);
    return true;
  })
  .slice(0, 8)
  .map((slug) => ({
    slug,
    labelEn: titleFromSlug(slug),
    href: `/categories/${slug}` as const,
  }));

export const ALL_CATEGORIES = Object.entries(data.verticals).flatMap(([verticalKey, vertical]) =>
  vertical.categories.map((slug) => ({
    slug,
    labelEn: titleFromSlug(slug),
    verticalKey,
    subRatings: vertical.subRatings ?? [],
    allowedProofTypes: vertical.allowedProofTypes ?? [],
    href: `/categories/${slug}` as const,
  }))
);

export const SEARCH_CHIPS = [
  { label: "Cafes in Gulshan", q: "cafe", area: "gulshan" },
  { label: "Dhanmondi dining", q: "dining", area: "dhanmondi" },
  { label: "Banani", q: "", area: "banani" },
  { label: "Uttara East", q: "", area: "uttara-east" },
] as const;

const primaryCategorySlug = CATEGORY_TILES[0]?.slug ?? "cafes";

export const HEADER_NAV = [
  { href: "/discover", label: "Discover" },
  { href: `/categories/${primaryCategorySlug}`, label: "Categories" },
  { href: "/offers", label: "Offers" },
  { href: "/dhaka/dhanmondi/cafes", label: "Stores" },
  { href: "/wallet", label: "My Rewards" },
] as const;

export const FOOTER_COLUMNS = [
  {
    title: "Explore",
    links: [
      { href: "/discover", label: "Discover businesses" },
      { href: "/categories/cafes", label: "Categories" },
      { href: "/dhaka/gulshan/cafes", label: "Dhaka listings" },
    ],
  },
  {
    title: "Your Khuji",
    links: [
      { href: "/wallet", label: "Trust wallet" },
      { href: "/account", label: "My account" },
      { href: "/claim", label: "Claim a business" },
    ],
  },
  {
    title: "For businesses",
    links: [
      { href: "/for-businesses", label: "List your business" },
      { href: "/for-enterprises", label: "For enterprises" },
      { href: "/dashboard", label: "Merchant portal" },
    ],
  },
  {
    title: "A little help",
    links: [
      { href: "/legal/privacy", label: "Privacy" },
      { href: "/legal/terms", label: "Terms" },
      { href: "/claim", label: "Neutrality Charter" },
    ],
  },
] as const;

export const TRUST_PANELS = [
  {
    kicker: "RECEIPT QR",
    title: "Bill-backed reviews",
    detail: "Counter QR tokens, never paid suppression.",
    href: "/discover",
  },
  {
    kicker: "TRXID HASH",
    title: "bKash & Nagad HMAC",
    detail: "Transaction IDs stored as hashes only.",
    href: "/wallet",
  },
  {
    kicker: "NEUTRALITY",
    title: "Negative reviews stay",
    detail: "Verified criticism is never hidden or deleted.",
    href: "/legal/terms",
  },
] as const;

export const FAQ_ITEMS = [
  {
    q: "How does KHUJI verify a review?",
    a: "Stage 1 accepts hashed bKash/Nagad TrxIDs, receipt photos, or merchant QR bill tokens. National ID images are never requested or stored.",
  },
  {
    q: "Why can I see a low rating?",
    a: "The Neutrality Charter forbids hiding or deleting verified negative reviews. Bayesian scores appear only after at least one rating exists.",
  },
  {
    q: "Where does map data come from?",
    a: "Dhaka geometries and many listings come from OpenStreetMap contributors (ODbL). Basemap tiles are served via OpenFreeMap.",
  },
] as const;
